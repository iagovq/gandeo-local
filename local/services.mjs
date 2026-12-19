import {execFileSync} from 'node:child_process';
import {readdirSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {createClient} from '@supabase/supabase-js';
import {api,config,email} from './config.mjs';

export function compose(args,input) {
  const {DB_PASS,JWT_SECRET,ANON_KEY,SERVICE_KEY} = config();
  const env = {...process.env,DB_PASS,JWT_SECRET,ANON_KEY,SERVICE_KEY};
  if (env.DOCKER_HOST && !/^(unix|npipe):/.test(env.DOCKER_HOST)) throw Error('Se requiere Docker local.');
  const endpoint = execFileSync('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],{encoding:'utf8'}).trim();
  if (!/^(unix|npipe):/.test(endpoint)) throw Error('Selecciona el contexto local de Docker.');
  return execFileSync('docker',['compose','-f','compose.yaml','-p','gandeo-personal',...args],{
    env,encoding:'utf8',input,stdio:input ? ['pipe','pipe','inherit'] : 'inherit',
  });
}
function sql(input) {
  return compose(['exec','-T','db','psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','supabase_admin','-d','postgres'],input);
}
export async function setup() {
  compose(['up','-d']);
  const settings = config();
  const client = createClient(api,settings.SERVICE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  for(let i=0;i<240;i++) {
    try {
      const [authRes, bucketsRes] = await Promise.all([
        fetch(api+'/auth/v1/health'),
        client.storage.listBuckets(),
      ]);
      if (authRes.ok && bucketsRes.data) break;
    } catch { /* The containers may still be starting. */ }
    if (i===239) throw Error('No se pudo iniciar Auth o Storage.');
    await delay(250);
  }
  const done = new Map(sql(`
    SET client_min_messages = warning;
    CREATE SCHEMA IF NOT EXISTS gandeo_local;
    CREATE TABLE IF NOT EXISTS gandeo_local.history(file text primary key, hash text not null);
    SELECT file, hash FROM gandeo_local.history;
  `).trim().split('\n').map(line=>line.split('|')));
  const migrations = [];
  for(const name of readdirSync('supabase/migrations').filter(x=>x.endsWith('.sql')).sort()) {
    if (!/^[a-zA-Z0-9_-]+\.sql$/.test(name)) throw Error('Nombre de migración no válido.');
    const text = readFileSync('supabase/migrations/'+name,'utf8').replaceAll('\r\n','\n');
    const hash = createHash('sha256').update(text).digest('hex');
    if (done.has(name)) {
      if (done.get(name)!==hash && JSON.parse(readFileSync('installer/legacy.json','utf8')).previous[hash]!==done.get(name)) throw Error('Ha cambiado una migración aplicada - '+name);
      continue;
    }
    const body = text.replace(/^begin;\s*$/im,'').replace(/^commit;\s*$/im,'');
    migrations.push(`\\echo ${name}
BEGIN;
${body}
INSERT INTO gandeo_local.history VALUES ('${name}','${hash}');
COMMIT;`);
  }
  if(migrations.length) {
    sql("SET client_min_messages = warning;\n"+migrations.join('\n')+"\nNOTIFY pgrst,'reload schema';");
    console.log('Migraciones locales aplicadas -',migrations.length);
  }
  const {data,error} = await client.auth.admin.listUsers();
  if (error) throw Error('No se pudo verificar el acceso local.');
  if(!data.users.some(u=>u.email===email)) {
    const result = await client.auth.admin.createUser({email,password:settings.password,email_confirm:true});
    if (result.error) throw Error('No se pudo crear el usuario local - '+result.error.message);
  }
}
