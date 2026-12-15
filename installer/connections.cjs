const fs=require('node:fs/promises');
const {join,delimiter}=require('node:path');
const {createHash}=require('node:crypto');
const {promisify}=require('node:util');
const exec=promisify(require('node:child_process').execFile);
const {pipeline}=require('node:stream/promises');
const {createWriteStream,createReadStream}=require('node:fs');

async function install(folder){
 const pkg=require('./codex.json')[process.platform+'-'+process.arch];
 const target=process.platform==='win32'?'x86_64-pc-windows-msvc':process.platform==='darwin'?
  (process.arch==='arm64'?'aarch64':'x86_64')+'-apple-darwin':'x86_64-unknown-linux-musl';
 const name=process.platform==='win32'?'codex.exe':'codex';
 await fs.mkdir(folder,{recursive:true,mode:0o700});
 const stage=await fs.mkdtemp(join(folder,'download-'));
 try{
  const path=join(stage,'codex.tgz');
  const response=await fetch(pkg.url,{redirect:'error',signal:AbortSignal.timeout(300000)});
  if(!response.ok)throw Error('download');
  await pipeline(response.body,createWriteStream(path,{flags:'wx',mode:0o600}));
  const hash=createHash('sha512');
  for await(const part of createReadStream(path))hash.update(part);
  if('sha512-'+hash.digest('base64')!==pkg.hash)throw Error('checksum');
  const tar=process.platform==='win32'?join(process.env.SystemRoot,'System32','tar.exe'):'/usr/bin/tar';
  await exec(tar,['-xzf',path,'-C',stage,'package/vendor/'+target+'/bin/'+name],{windowsHide:true});
  const binary=join(stage,'package','vendor',target,'bin',name);
  await fs.chmod(binary,0o700);
  await fs.rename(binary,join(folder,name));
 }finally{await fs.rm(stage,{recursive:true,force:true});}
}

async function connect({win,dialog,folder,findCodex}){
 const message=(message,detail,button)=>dialog.showMessageBox(win,{message,detail,buttons:['Cancelar',button],cancelId:0,defaultId:0});
 let command;
 try{command=findCodex(folder);}catch{
  const ok=await message('Descargar Codex de OpenAI','Solo se instala si lo necesitas. Reserva hasta 600 MB durante la descarga. Después podrás iniciar sesión con ChatGPT.','Descargar');
  if(!ok.response)return false;
  await install(folder);
  command=findCodex(folder);
 }
 const [bin,dir]=command;
 const run=(args,timeout)=>exec(bin,args,{timeout,cwd:require('node:os').homedir(),windowsHide:true,
  env:{...process.env,PATH:[dir,process.env.PATH].join(delimiter)}});
 const check=async()=>{try{const result=await run(['login','status'],15000);return (result.stderr+result.stdout).includes('Logged in using ChatGPT');}catch{return false;}};
 if(!await check()){
  if(!(await message('Conectar ChatGPT','Se abrirá el navegador para autorizar el cliente oficial de OpenAI. Gandeo no recibe tu contraseña.','Iniciar sesión')).response)return false;
  await run(['login'],180000);
  if(!await check())throw Error('login');
 }
 return true;
}
module.exports={connect};
