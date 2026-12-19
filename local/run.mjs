import {createRequire} from 'node:module';
import {execFileSync,spawn} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {api,config,configPath,email,origin} from './config.mjs';
import {compose,setup} from './services.mjs';

const mode = process.argv[2];
if (mode === 'stop') {
  compose(['stop']);
  process.exit();
}
if (mode === 'key') {
  if (!existsSync(configPath)) throw Error('Inicia Gandeo Local primero.');
  console.log('Contraseña personal -',config().password);
  process.exit();
}
if (existsSync('.env.local') || existsSync('.env.production.local') || existsSync('.env') || existsSync('.env.production')) {
  throw Error('Usa un directorio dedicado sin archivos .env de otras instalaciones.');
}
if (mode !== 'build') await setup();
const settings = config();
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
  /^(PATH|HOME|USER|USERPROFILE|APPDATA|LOCALAPPDATA|TEMP|TMP|TMPDIR|SystemRoot|COMSPEC|PATHEXT|LANG|SHELL|TERM|WINDIR|NUMBER_OF_PROCESSORS)$/i.test(name)));
Object.assign(env,{
  GANDEO_LOCAL:'1', NEXT_PUBLIC_GANDEO_LOCAL:'1', NEXT_TELEMETRY_DISABLED:'1',
  NEXT_PUBLIC_SUPABASE_URL:api, NEXT_PUBLIC_APP_URL:origin, NEXT_PUBLIC_SITE_URL:origin,
  NEXT_PUBLIC_SUPABASE_ANON_KEY:settings.ANON_KEY,SUPABASE_SERVICE_ROLE_KEY:settings.SERVICE_KEY,
  BILLING_INTERNAL_ACCESS_EMAILS:email,
});
const next = 'node_modules/next/dist/bin/next';
const stamp = '.next/gandeo-local-version';
const version = createHash('sha256').update(settings.ANON_KEY).update(readFileSync('package.json')).digest('hex');
if (mode === 'build' || !existsSync('.next/BUILD_ID') || !existsSync(stamp) || readFileSync(stamp,'utf8')!==version) {
  execFileSync(process.execPath,[next,'build'],{stdio:'inherit',env});
  writeFileSync(stamp,version);
}
if (mode === 'build') process.exit();
const server = spawn(process.execPath,[next,'start','-H','127.0.0.1','-p','3167'],{stdio:'inherit',env});
process.on('SIGINT',()=>server.kill());
process.on('SIGTERM',()=>server.kill());
server.on('exit',code=>process.exit(code ?? 0));
const url = origin+'/es/dashboard';
console.log('Gandeo Local - '+url+'\nConsulta tu contraseña con npm run local:clave en otra terminal.');
if(mode !== 'server') {
  const probeUrl = origin+'/robots.txt';
  for(let i=0;i<200;i++) {
    await delay(150);
    try {
      if (!(await fetch(probeUrl)).ok) continue;
    } catch { continue; }
    if (mode === 'desktop') {
      const executable = createRequire(import.meta.url)('../desktop/node_modules/electron');
      const window = spawn(executable,['desktop/personal.cjs'],{stdio:'inherit',env});
      window.once('exit',()=>server.kill());
      break;
    }
    const [command,...args] = process.platform === 'win32' ? ['rundll32','url.dll,FileProtocolHandler',url]
      : process.platform === 'darwin' ? ['open',url] : ['xdg-open',url];
    spawn(command,args,{stdio:'ignore'}).on('error',()=>console.log(url));
    break;
  }
}
