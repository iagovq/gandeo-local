import {execFileSync} from 'node:child_process';
import {copyFileSync,mkdirSync,writeFileSync,openSync,closeSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {folder,configPath} from './config.mjs';
import {compose} from './services.mjs';
if(!existsSync(configPath)) throw Error('Inicia Gandeo primero.');
const dest = join(folder,'copias',new Date().toISOString().replaceAll(':','-'));
const volumes = ['database','originals'];
const volumeName = name => 'gandeo-personal_'+name;
for(const name of volumes) execFileSync('docker',['volume','inspect',volumeName(name)],{stdio:'ignore'});
mkdirSync(dest,{recursive:true,mode:0o700});
compose(['stop']);
try {
  for(const name of volumes) {
    const fd = openSync(join(dest,name+'.tar'),'wx',0o600);
    try {
      execFileSync('docker',['run','--rm','--network','none','--entrypoint','tar',
        '-v',volumeName(name)+':/data:ro','nginx:1.28-alpine','-C','/data','-cf','-','.'],
        {stdio:['ignore',fd,'inherit']});
    } finally { closeSync(fd); }
  }
  copyFileSync(configPath,join(dest,'config.json'));
  writeFileSync(join(dest,'completa.txt'),'Gandeo Local - PostgreSQL 17\n');
  console.log('Copia local guardada en',dest);
} finally { compose(['start']); }
