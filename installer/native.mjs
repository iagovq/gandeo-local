import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync,existsSync,mkdirSync,readFileSync,readdirSync,rmSync,symlinkSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const binaries = {
  'darwin-arm64':['macos-aarch64.tar.xz','8cde0b4272939cf2f7c8e081068a41e9da4335bfd1d7c94716772a4ee4b324d4'],
  'darwin-x64':['macos-x86-64.tar.xz','c95f7fa58cc31593036827990ef50ee8922ba82ad77413f7d105a76d5e94c18d'],
  'linux-x64':['linux-static-x86-64.tar.xz','335ea29f00145705fb569b1268b9c8e53d062f8f6f9188192e92ea3781d2dca1'],
  'win32-x64':['windows-x86-64.zip','77c9e51d7c177a8e1a1e7399f1c43ebecd4c0a895c231b58a3e524a87df115ea'],
};
const target = process.platform+'-'+process.arch;
const [file,hash] = binaries[target];
const pg = 'node_modules/@embedded-postgres/'+target.replace('win32','windows');
const archive = 'bundle/postgrest-v16.6-'+file;
const bin = 'bundle/native/bin';
const run = (cmd,...args)=>execFileSync(cmd,args,{encoding:'utf8'});
rmSync('bundle/native',{recursive:true,force:true});
mkdirSync(bin,{recursive:true});
if (!existsSync(archive)) run('curl','-fLsS','--retry','3','-o',archive,'https://github.com/PostgREST/postgrest/releases/download/v16.6/postgrest-v16.6-'+file);
if(createHash('sha256').update(readFileSync(archive)).digest('hex')!==hash) throw Error('PostgREST checksum');
if(existsSync(pg+'/scripts/hydrate-symlinks.js')) run(process.execPath,resolve(pg,'scripts/hydrate-symlinks.js'));
cpSync(pg+'/native','bundle/native',{recursive:true,verbatimSymlinks:true});
cpSync(pg+'/LICENSE.md','bundle/native/POSTGRES-LICENSE.md');
run('tar','-xf',archive,'-C',bin);
if(process.platform==='darwin'){
  const exe=bin+'/postgrest';
  const dep=run('otool','-L',exe).match(/\s(\/[^\s]+\/libpq\.5\.dylib) /);
  if(dep)run('install_name_tool','-change',dep[1],'@executable_path/../lib/libpq.5.dylib',exe);
  const seen=new Map();
  for(const name of readdirSync('bundle/native/lib').sort((a,b)=>b.length-a.length)) {
    if(!name.endsWith('.dylib')) continue;
    const path=join('bundle/native/lib',name);
    const digest=createHash('sha256').update(readFileSync(path)).digest('hex');
    if(seen.has(digest)) {
      rmSync(path);
      symlinkSync(seen.get(digest),path);
    } else seen.set(digest,name);
  }
  for(const name of readdirSync('bundle/native',{recursive:true})) {
    const path=join('bundle/native',name);
    if(!lstatSync(path).isFile() || !(/\.(so|dylib)$/.test(name) || name.startsWith('bin/'))) continue;
    if(run('lipo','-archs',path).trim().includes(' ')) run('lipo',path,'-thin',process.arch==='x64'?'x86_64':'arm64','-output',path);
    run('codesign','-fs','-',path);
  }
}
run(bin+'/postgres','--version');
run(bin+'/postgrest','--version');
