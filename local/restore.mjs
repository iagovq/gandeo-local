import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync,mkdirSync,copyFileSync,constants,openSync,closeSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {configPath,folder} from './config.mjs';
const src = resolve(process.argv[2] || '.');
if (!process.argv[2] || existsSync(configPath)) throw Error('Restauración solo en un equipo nuevo y con la ruta de una copia.');
if (readFileSync(join(src,'completa.txt'),'utf8').trim() !== 'Gandeo Local - PostgreSQL 17') throw Error('Copia incompleta.');
const volumes = ['database','originals'];
const docker = (...args) => execFileSync('docker',args,{encoding:'utf8'}).trim();
if (process.env.DOCKER_HOST || !/^(unix|npipe):/.test(docker('context','inspect','--format','{{.Endpoints.docker.Host}}'))) throw Error('Selecciona el contexto local de Docker.');
const existing = docker('volume','ls','--format','{{.Name}}').split('\n');
for (const name of volumes) {
  if (existing.includes('gandeo-personal_'+name) || !existsSync(join(src,name+'.tar'))) throw Error('Volumen existente o copia incompleta.');
}
mkdirSync(folder,{recursive:true,mode:0o700});
for(const name of volumes) {
  const volume = 'gandeo-personal_'+name;
  docker('volume','create','--label','com.docker.compose.project=gandeo-personal','--label','com.docker.compose.volume='+name,volume);
  const fd = openSync(join(src,name+'.tar'),'r');
  try {
    execFileSync('docker',['run','--rm','-i','--network','none','--entrypoint','tar','-v',volume+':/data',
      'nginx:1.28-alpine','-C','/data','-xpf','-'],{stdio:[fd,'inherit','inherit']});
  } finally { closeSync(fd); }
}
copyFileSync(join(src,'config.json'),configPath,constants.COPYFILE_EXCL);
console.log('Copia restaurada. Inicia Gandeo Local.');
