import {execFileSync} from 'node:child_process';
import {cpSync,rmSync,existsSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const origin = 'http://127.0.0.1:3267';
if (existsSync('.env.local') || existsSync('.env.production.local') || existsSync('.env.production') || existsSync('.env')) throw Error('Usa un checkout limpio sin .env.');
const env={...process.env,NEXT_PUBLIC_GANDEO_DESKTOP:'1',GANDEO_BUNDLE:'1', GANDEO_LOCAL:'1',NEXT_PUBLIC_GANDEO_LOCAL:'1',
  NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:3268',NEXT_PUBLIC_APP_URL:origin,NEXT_PUBLIC_SITE_URL:origin,
  NEXT_TELEMETRY_DISABLED:'1',NEXT_PUBLIC_SUPABASE_ANON_KEY:'gandeo-local',SUPABASE_SERVICE_ROLE_KEY:'build-only'};
execFileSync(process.execPath,['node_modules/next/dist/bin/next','build'],{env,stdio:'inherit'});
const root='installer/bundle';
const dest=root+'/web';
rmSync(dest,{recursive:true,force:true});
mkdirSync(dest,{recursive:true});
for(const name of ['server.js','package.json','node_modules','.next','desktop/runtime']){
  const src='.next/standalone/'+name;
  if (existsSync(src)) cpSync(src,dest+'/'+name,{recursive:true,verbatimSymlinks:true});
}
cpSync('.next/static',dest+'/.next/static',{recursive:true});
cpSync('public',dest+'/public',{recursive:true});
cpSync('supabase/migrations',root+'/migrations',{recursive:true});
