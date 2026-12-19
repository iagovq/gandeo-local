const { Pool } = require('pg');
const {promisify} = require('node:util');
const exec = promisify(require('node:child_process').execFile);
const {createHash,randomBytes,randomUUID} = require('node:crypto');
const {join} = require('node:path');
const fs = require('node:fs/promises');
const {existsSync} = require('node:fs');
const {createServer} = require('node:net');
const host='127.0.0.1';
const email='local@gandeo.invalid';

function freePort() {
  const listener=createServer();
  return new Promise((resolve,reject)=>{
    listener.once('error',reject);
    listener.listen(0,host,()=>{
      const port=listener.address().port;
      listener.close(()=>resolve(port));
    });
  });
}
async function migrate(client,bundle,password) {
  const result=await client.query("SELECT to_regclass('gandeo_local.history') AS history");
  if(!result.rows[0].history) {
    await client.query('BEGIN');
    await client.query(await fs.readFile(join(__dirname,'bootstrap.sql'),'utf8'));
    await client.query("ALTER ROLE authenticator PASSWORD '"+password+"'");
    await client.query('INSERT INTO auth.users(id,email,last_sign_in_at) VALUES($1,$2,now())',[randomUUID(),email]);
    await client.query('COMMIT');
  }
  const done=new Map((await client.query('SELECT file,hash FROM gandeo_local.history')).rows.map(r=>[r.file,r.hash]));
  const dir=join(bundle,'migrations');
  const files=(await fs.readdir(dir)).filter(n=>n.endsWith('.sql')).sort();
  // Old installations include retired migrations. Accept only exact known hashes.
  const legacy = require('./legacy.json');
  const retired = new Set(legacy.retired);
  if(!files.length || [...done].some(([n,hash])=>!files.includes(n) && !retired.has(hash))) throw Error('Se necesita una versión más reciente de Gandeo.');
  await client.query('BEGIN');
  for(const name of files){
    const text=(await fs.readFile(join(dir,name),'utf8')).replaceAll('\r\n','\n');
    const hash=createHash('sha256').update(text).digest('hex');
    if(done.has(name)){
      if(hash!==done.get(name) && legacy.previous[hash]!==done.get(name))throw Error('Migración modificada - '+name);
      continue;
    }
    try{
      await client.query(text.replace(/^begin;\s*$/im,'').replace(/^commit;\s*$/im,''));
      await client.query('INSERT INTO gandeo_local.history VALUES($1,$2)',[name,hash]);
    }catch(error){throw Error(name+' - '+error.message);}
  }
  await client.query('COMMIT');
  const {rows:[user]}=await client.query('UPDATE auth.users SET last_sign_in_at=now() WHERE email=$1 RETURNING id,email',[email]);
  return user;
}
async function database(bundle,root) {
  await fs.mkdir(root,{recursive:true,mode:0o700});
  const data=join(root,'postgres');
  const secret=join(root,'instance.json');
  const bin=name=>join(bundle,'native','bin',name+(process.platform==='win32'?'.exe':''));
  if(!existsSync(secret)){
    if(existsSync(data)) throw Error('Falta el fichero de acceso local. Recupera la copia completa.');
    await fs.writeFile(secret, JSON.stringify({password:randomBytes(32).toString('hex'),apiPassword:randomBytes(32).toString('hex')}),{mode:0o600,flag:'wx'});
  }
  const {password,apiPassword}=JSON.parse(await fs.readFile(secret,'utf8'));
  if(![password,apiPassword].every(s=>/^[a-f0-9]{64}$/.test(s))) throw Error('Configuración local no válida.');
  const opts={windowsHide:true,timeout:90000,env:{...process.env,LC_ALL:'C',LANG:'C'}};
  if(!existsSync(join(data,'PG_VERSION'))){
    const temp=await fs.mkdtemp(join(root,'init-'));
    const pw=join(temp,'password');
    await fs.writeFile(pw,password+'\n',{mode:0o600});
    try{
      await exec(bin('initdb'),['-D',join(temp,'db'),'-U','postgres','--pwfile='+pw,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'],opts);
      await fs.rename(join(temp,'db'),data);
    }finally{await fs.rm(temp,{recursive:true,force:true});}
  }
  const port=await freePort();
  const control=(...args)=>new Promise((resolve,reject)=>{
    // On Windows a background server can inherit pg_ctl's pipes and hold them open.
    const child=require('node:child_process').spawn(bin('pg_ctl'),['-D',data,'-w',...args],{...opts,stdio:'ignore'});
    child.once('error',reject);
    child.once('exit',code=>code===0?resolve():reject(Error('PostgreSQL - '+args[0])));
  });
  const flags='-h '+host+' -p '+port+' -c shared_buffers=64MB -c effective_cache_size=256MB -c random_page_cost=1.1 -c max_connections=32 -c work_mem=4MB -c maintenance_work_mem=32MB -c max_parallel_workers_per_gather=0 -c max_logical_replication_workers=0 -c autovacuum_max_workers=1 -c log_min_error_statement=panic'+(process.platform==='win32'?'':" -c unix_socket_directories=''");
  await control('start','-l',join(root,'postgres.log'),'-o',flags);
  const pool=new Pool({host,port,user:'postgres',password,database:'postgres',max:2,idleTimeoutMillis:4000,connectionTimeoutMillis:5000});
  async function close(){await pool.end();await control('stop','-m','fast');}
  let client;
  try{
    client=await pool.connect();
    const user=await migrate(client,bundle,apiPassword);
    client.release();
    return {user,pool,close,bin,uri:'postgres://authenticator:'+apiPassword+'@'+host+':'+port+'/postgres'};
  }catch(error){client?.release(true);await close();throw error;}
}
module.exports={database,freePort,host};
