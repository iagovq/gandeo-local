const {app,BrowserWindow,Menu,dialog,session,shell,ipcMain} = require('electron');
const {join,resolve,dirname} = require('node:path');
const {createHash} = require('node:crypto');
const {createWriteStream} = require('node:fs');
const fs = require('node:fs/promises');
const os = require('node:os');
const {execFile,spawn} = require('node:child_process');
const {promisify} = require('node:util');
const {pathToFileURL} = require('node:url');
const execFileAsync = promisify(execFile);
const {start,origin}=require('./server.cjs');
const repo='iagovq/gandeo-local';
const releasesPage='https://github.com/'+repo+'/releases';
const allowedUpdateHosts=new Set(['github.com','objects.githubusercontent.com','release-assets.githubusercontent.com']);
const maxUpdateBytes=500*1024*1024;
const cloud='https://app.gandeo.com';
const bundle=app.isPackaged?join(process.resourcesPath,'bundle'):join(__dirname,'bundle');
const root=join(app.getPath('userData'),'Datos');
const assistant=require('./assistant.cjs').assistantProfiles(join(root,'..','Gandino'),require('electron').safeStorage,connect);
const welcome=pathToFileURL(join(__dirname,'welcome.html')).href;
app.commandLine.appendSwitch('disk-cache-size','134217728');
const prefs={sandbox:true,contextIsolation:true,nodeIntegration:false};
let win,services,loading=false,quitting=false,pendingQuit=false,pendingUpdate=null,updating=false;
function finished(){
  loading=false;
  if(pendingQuit)app.quit();
}

function allowWeb(content,url) {
  const internal=value=>value.startsWith(url+'/');
  const external=value=>{if(value.startsWith('https://')) void shell.openExternal(value);};
  for(const name of ['will-navigate','will-redirect']){
    content.on(name,(event,value)=>{
      if(internal(value))return;
      event.preventDefault();
      external(value);
    });
  }
  content.setWindowOpenHandler(({url:value})=>{
    if(internal(value)) void content.loadURL(value);
    else external(value);
    return {action:'deny'};
  });
  content.session.setPermissionRequestHandler((wc,permission,done,details)=>{
    const trusted=wc===content && internal(wc.getURL()) && details.isMainFrame && internal(details.requestingUrl);
    const write=permission==='clipboard-sanitized-write' && wc.isFocused();
    const microphone=permission==='media' && details.mediaTypes?.every(type=>type==='audio');
    done(Boolean(trusted && (write || microphone)));
  });
}
function status(text){
  if(win && !win.isDestroyed() && win.webContents.getURL()===welcome)
    void win.webContents.executeJavaScript('document.querySelector("output").textContent='+JSON.stringify(text));
}
function showUpdateBanner(release){
  if(!win || win.isDestroyed() || win.webContents.getURL()!==welcome)return;
  if(!release){
    void win.webContents.executeJavaScript('(()=>{const b=document.getElementById("update-banner");if(b)b.hidden=true;})()');
    return;
  }
  const msg='Nueva versión Gandeo '+release.version+(release.prerelease?' (prueba)':'')+' disponible.';
  void win.webContents.executeJavaScript(
    '(()=>{const b=document.getElementById("update-banner");const t=document.getElementById("update-text");if(b&&t){t.textContent='+JSON.stringify(msg)+';b.hidden=false;}})()'
  );
}
function parseVersion(tag){
  if(typeof tag!=='string')return null;
  const match=/^v([0-9]+)\.([0-9]+)\.([0-9]+)(-certified)?$/.exec(tag);
  if(!match)return null;
  return {version:match[1]+'.'+match[2]+'.'+match[3],parts:[Number(match[1]),Number(match[2]),Number(match[3])],certified:Boolean(match[4])};
}
function compareVersions(a,b){
  const pa=typeof a==='string'?parseVersion('v'+a)?.parts:a;
  const pb=typeof b==='string'?parseVersion('v'+b)?.parts:b;
  if(!pa || !pb)return 0;
  for(let i=0;i<3;i+=1){if(pa[i]!==pb[i])return pa[i]-pb[i];}
  return 0;
}
function assetName(version,platform=process.platform,arch=process.arch){
  if(platform==='darwin')return 'Gandeo-'+version+'-mac-'+arch+'.dmg';
  if(platform==='win32')return 'Gandeo-'+version+'-win-x64.exe';
  return 'Gandeo-'+version+'-linux-x86_64.AppImage';
}
function selectRelease(releases,currentVersion,platform=process.platform,arch=process.arch){
  if(!Array.isArray(releases))return null;
  const candidates=[];
  for(const release of releases){
    if(!release || release.draft)continue;
    const parsed=parseVersion(release.tag_name);
    if(!parsed)continue;
    const name=assetName(parsed.version,platform,arch);
    const asset=release.assets?.find(item=>item?.name===name);
    const sums=release.assets?.find(item=>item?.name==='SHA256SUMS.txt');
    if(!asset?.browser_download_url || !sums?.browser_download_url)continue;
    candidates.push({
      tag:release.tag_name,
      version:parsed.version,
      parts:parsed.parts,
      certified:parsed.certified,
      prerelease:Boolean(release.prerelease),
      name,
      downloadUrl:asset.browser_download_url,
      sumsUrl:sums.browser_download_url,
    });
  }
  candidates.sort((a,b)=>{
    const cmp=compareVersions(b.parts,a.parts);
    if(cmp!==0)return cmp;
    if(a.certified!==b.certified)return a.certified?-1:1;
    if(a.prerelease!==b.prerelease)return a.prerelease?1:-1;
    return 0;
  });
  const best=candidates[0];
  if(!best || compareVersions(best.parts,currentVersion)<=0)return null;
  return best;
}
function parseSha256Sums(text,filename){
  if(typeof text!=='string' || typeof filename!=='string')return null;
  let found=null;
  for(const rawLine of text.split(/\r?\n/)){
    const line=rawLine.trim();
    if(!line)continue;
    const match=/^([a-f0-9]{64})\s+\*?(.+)$/i.exec(line);
    if(!match)continue;
    if(match[2].trim()===filename){
      if(found)return null;
      found=match[1].toLowerCase();
    }
  }
  return found;
}
function assertAllowedDownloadUrl(rawUrl){
  const parsed=new URL(rawUrl);
  if(parsed.protocol!=='https:' || !allowedUpdateHosts.has(parsed.hostname.toLowerCase()))throw Error('url');
  return parsed.href;
}
async function fetchAllowed(rawUrl,timeoutMs=20000){
  let current=assertAllowedDownloadUrl(rawUrl);
  for(let hop=0;hop<6;hop+=1){
    const response=await fetch(current,{redirect:'manual',signal:AbortSignal.timeout(timeoutMs)});
    if(response.status>=300 && response.status<400){
      const location=response.headers.get('location');
      if(!location)throw Error('redirect');
      current=assertAllowedDownloadUrl(new URL(location,current).href);
      continue;
    }
    if(!response.ok)throw Error('http');
    return response;
  }
  throw Error('redirect');
}
async function downloadVerifiedAsset(release,destDir,onProgress){
  const sumsRes=await fetchAllowed(release.sumsUrl,15000);
  const expected=parseSha256Sums(await sumsRes.text(),release.name);
  if(!expected)throw Error('checksum_missing');
  const filePath=join(destDir,release.name);
  const res=await fetchAllowed(release.downloadUrl,300000);
  const total=Number(res.headers.get('content-length'))||0;
  if(total>maxUpdateBytes)throw Error('size');
  if(!res.body)throw Error('empty');
  const hash=createHash('sha256');
  const out=createWriteStream(filePath,{mode:0o600});
  let received=0,lastPct=-1;
  try{
    const reader=res.body.getReader();
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      received+=value.byteLength;
      if(received>maxUpdateBytes)throw Error('size');
      hash.update(value);
      if(!out.write(value))await new Promise(resolveWrite=>out.once('drain',resolveWrite));
      if(total>0 && onProgress){
        const pct=Math.min(100,Math.floor((received/total)*100));
        if(pct!==lastPct && (pct%5===0 || pct===100)){lastPct=pct;onProgress(pct);}
      }
    }
    await new Promise((resEnd,rejEnd)=>out.end(err=>err?rejEnd(err):resEnd()));
    const actual=hash.digest('hex').toLowerCase();
    if(actual!==expected)throw Error('checksum_mismatch');
    return filePath;
  }catch(error){
    out.destroy();
    await fs.rm(filePath,{force:true}).catch(()=>{});
    throw error;
  }
}
async function local(){
  if(loading)return;
  loading=true;
  try{
    if(!services)services=await start(bundle,root,status,assistant);
    // A worker left by 0.3 can intercept navigation outside the authenticated webContents.
    // Keep IndexedDB (including any pending edits), cookies and the Cloud partition.
    await session.defaultSession.clearStorageData({origin,storages:['serviceworkers']});
    if(!quitting)await win.loadURL(origin+'/api/desktop/session');
  }catch(error){
    if(!quitting){
      await win.loadURL(welcome);
      status('No se pudo iniciar Gandeo Local. Cierra otras instancias y vuelve a intentarlo.');
      if(!app.isPackaged)console.error(error.message.slice(0,200));
    }
  }finally{finished();}
}
let remote,connecting=false;
async function connect(){
  if(connecting)return false;
  connecting=true;
  try{
    const {findCodex}=require(join(bundle,'web','desktop','runtime','ai.cjs'));
    return await require('./connections.cjs').connect({win,dialog,folder:join(root,'..','Codex'),findCodex});
  }catch{return false;}
  finally{connecting=false;}
}
async function migrate(){
  if(loading)return;
  loading=true;
  try{
    if(!services)services=await start(bundle,root,status,assistant);
    await require('./transfer.cjs').transfer({db:services.db,win,dialog,session,cloud,online});
  }catch{dialog.showErrorBox('Gandeo','No se pudo abrir la explotación local.');}
  finally{finished();}
}
async function checkForUpdates({silent=false}={}){
  try{
    const response=await fetch('https://api.github.com/repos/'+repo+'/releases?per_page=20',{
      headers:{Accept:'application/vnd.github+json','User-Agent':'Gandeo-Local/'+app.getVersion()},
      signal:AbortSignal.timeout(12000),
    });
    if(!response.ok)throw Error('api');
    const releases=await response.json();
    const newest=selectRelease(releases,app.getVersion());
    pendingUpdate=newest;
    showUpdateBanner(newest);
    return newest;
  }catch{
    if(!silent)throw Error('fetch');
    return null;
  }
}
async function stopServicesForUpdate(){
  if(services){
    status('Guardando y cerrando la base de datos local…');
    await services.close();
    services=null;
  }
}
async function installUpdate(release){
  if(updating || loading)return;
  updating=true;
  loading=true;
  let tempDir=null;
  let keepTemp=false;
  try{
    if(win.webContents.getURL()!==welcome)await win.loadURL(welcome);
    status('Descargando Gandeo '+release.version+'…');
    tempDir=await fs.mkdtemp(join(os.tmpdir(),'gandeo-update-'));
    await fs.chmod(tempDir,0o700).catch(()=>{});
    const downloaded=await downloadVerifiedAsset(release,tempDir,pct=>{
      status('Descargando Gandeo '+release.version+'… '+pct+' %');
    });
    status('Integridad SHA-256 verificada. Preparando instalación…');
    if(process.platform==='darwin'){
      const appPath=app.isPackaged?resolve(process.execPath,'../../..'):'';
      const canSwap=app.isPackaged && appPath.endsWith('/Gandeo.app');
      if(canSwap){
        const parent=dirname(appPath);
        const mountDir=join(tempDir,'mnt');
        await fs.mkdir(mountDir,{recursive:true,mode:0o700});
        try{
          await fs.access(parent,require('node:fs').constants.W_OK);
          await execFileAsync('hdiutil',['attach','-nobrowse','-readonly','-mountpoint',mountDir,downloaded],{timeout:60000});
          const srcApp=join(mountDir,'Gandeo.app');
          await execFileAsync('codesign',['--verify','--deep','--strict',srcApp],{timeout:60000});
          const staged=join(parent,'.Gandeo-update-'+process.pid+'.app');
          const backup=join(parent,'.Gandeo-backup-'+process.pid+'.app');
          await fs.rm(staged,{recursive:true,force:true}).catch(()=>{});
          await execFileAsync('ditto',[srcApp,staged],{timeout:120000});
          await execFileAsync('codesign',['--verify','--deep','--strict',staged],{timeout:60000});
          await stopServicesForUpdate();
          const swapScript=[
            'pid="$1"; mnt="$2"; tmp="$3"; dst="$4"; bak="$5"; tdir="$6"',
            'i=0; while kill -0 "$pid" 2>/dev/null && [ "$i" -lt 60 ]; do sleep 0.5; i=$((i+1)); done',
            'rm -rf "$bak"',
            'if mv "$dst" "$bak"; then',
            '  if mv "$tmp" "$dst"; then rm -rf "$bak"; else mv "$bak" "$dst"; rm -rf "$tmp"; fi',
            'else rm -rf "$tmp"; fi',
            'hdiutil detach "$mnt" -quiet 2>/dev/null || true',
            'rm -rf "$tdir"',
            'env -u ELECTRON_RUN_AS_NODE open -a "$dst"',
          ].join('\n');
          keepTemp=true;
          spawn('/bin/sh',['-c',swapScript,'gandeo-update',String(process.pid),mountDir,staged,appPath,backup,tempDir],{detached:true,stdio:'ignore'}).unref();
          quitting=true;
          app.exit(0);
          return;
        }catch{
          await execFileAsync('hdiutil',['detach',mountDir,'-quiet']).catch(()=>{});
        }
      }
      keepTemp=true;
      status('Paquete verificado. Abriendo instalador de Gandeo '+release.version+'…');
      await shell.openPath(downloaded);
      dialog.showMessageBox(win,{
        message:'Arrastra Gandeo a Aplicaciones',
        detail:'Gandeo '+release.version+' se ha descargado y verificado por SHA-256. Arrastra el icono a Aplicaciones (reemplazar) y vuelve a abrirlo. Tus datos se conservan intactos.',
      });
      return;
    }
    if(process.platform==='win32'){
      await stopServicesForUpdate();
      keepTemp=true;
      spawn(downloaded,[],{detached:true,stdio:'ignore'}).unref();
      quitting=true;
      app.exit(0);
      return;
    }
    await fs.chmod(downloaded,0o755);
    const currentAppImage=process.env.APPIMAGE;
    if(currentAppImage){
      try{
        const dir=dirname(currentAppImage);
        await fs.access(dir,require('node:fs').constants.W_OK);
        const staged=join(dir,'.Gandeo-update-'+process.pid+'.AppImage');
        await fs.copyFile(downloaded,staged);
        await fs.chmod(staged,0o755);
        await stopServicesForUpdate();
        await fs.rename(staged,currentAppImage);
        app.relaunch({execPath:currentAppImage});
        quitting=true;
        app.exit(0);
        return;
      }catch{}
    }
    keepTemp=true;
    shell.showItemInFolder(downloaded);
    status('AppImage verificado y descargado en '+downloaded+'.');
  }catch(error){
    const detail=error?.message==='checksum_mismatch'
      ?'La verificación SHA-256 no coincidió y el archivo se ha eliminado por seguridad.'
      :'No se pudo completar la descarga automática. Puedes abrir la página de versiones para actualizar manualmente.';
    status(detail);
    const choice=await dialog.showMessageBox(win,{message:'Error al actualizar Gandeo',detail,buttons:['Cerrar','Abrir descargas'],defaultId:0,cancelId:0});
    if(choice.response===1)await shell.openExternal(releasesPage);
  }finally{
    if(tempDir && !keepTemp)await fs.rm(tempDir,{recursive:true,force:true}).catch(()=>{});
    updating=false;
    finished();
  }
}
async function updateNow(){
  if(updating || loading)return;
  const release=pendingUpdate || await checkForUpdates({silent:true});
  if(!release)return dialog.showMessageBox(win,{message:'Gandeo '+app.getVersion()+' está actualizado.'});
  const result=await dialog.showMessageBox(win,{
    message:'Actualizar a Gandeo '+release.version,
    detail:'Se descargará y verificará la integridad (SHA-256) antes de instalarla. Tus explotaciones y documentos se conservan.'+(release.prerelease?' (Versión de prueba.)':''),
    buttons:['Ahora no','Actualizar ahora'],defaultId:1,cancelId:0,
  });
  if(result.response===1)await installUpdate(release);
}
async function updates(){
  try{
    const newest=await checkForUpdates({silent:false});
    if(!newest)return dialog.showMessageBox(win,{message:'Gandeo '+app.getVersion()+' está actualizado.'});
    const result=await dialog.showMessageBox(win,{
      message:'Gandeo '+newest.version+' disponible',
      detail:'Se descargará y verificará por SHA-256 desde GitHub. Tus datos se conservan.'+(newest.prerelease?' (Versión de prueba.)':''),
      buttons:['Ahora no','Actualizar ahora'],defaultId:1,cancelId:0,
    });
    if(result.response===1)await installUpdate(newest);
  }catch{await shell.openExternal(releasesPage);}
}
function online(){
  if(remote&&!remote.isDestroyed()){remote.focus();return;}
  remote=new BrowserWindow({width:1320,height:870,title:'Gandeo - Cloud',webPreferences:{...prefs,partition:'persist:gandeo-cloud'}});
  allowWeb(remote.webContents,cloud);
  remote.loadURL(cloud+'/es/dashboard').catch(()=>{
    if(!remote.isDestroyed()){remote.close();dialog.showErrorBox('Gandeo Cloud','Comprueba tu conexión a internet.');}
  });
}
async function home(){
  if(loading)return;
  loading=true;
  try{
    await win.loadURL(welcome);
    if(services){
      status('Cerrando los datos de este equipo…');
      await services.close();
      services=null;
      status('');
    }
  }catch{status('No se pudo cerrar el panel. Reinicia Gandeo.');}
  finally{finished();}
}
async function backup(){
  if(loading||!services)return;
  const result=await dialog.showOpenDialog(win,{title:'Guardar copia completa en una carpeta privada',properties:['openDirectory','createDirectory']});
  if(result.canceled)return;
  const dest=join(result.filePaths[0],'Gandeo-'+new Date().toISOString().replaceAll(':','-'));
  if(resolve(dest).startsWith(resolve(root)))return;
  loading=true;
  try{
    await win.loadURL(welcome);
    status('Guardando una copia de todas las explotaciones y documentos…');
    await services.close(); services=null;
    await fs.cp(root,dest,{recursive:true,errorOnExist:true,force:false});
    await fs.writeFile(join(dest,'copia-completa.txt'),'Gandeo Local - PostgreSQL 17');
    await fs.chmod(dest,0o700).catch(()=>{});
    await fs.chmod(join(dest,'instance.json'),0o600).catch(()=>{});
    status('Copia guardada en '+dest+' (guárdala en un lugar privado: contiene datos y documentos sin cifrar).');
  }catch{status('No se pudo guardar la copia. Revisa el espacio disponible.');}
  finally{finished();}
}
async function restore(){
  if(loading||services)return;
  if(await fs.stat(root).catch(()=>null)){
    status('Para proteger tus datos solo se puede restaurar en una instalación vacía.');
    return;
  }
  const result=await dialog.showOpenDialog(win,{title:'Seleccionar una copia propia de Gandeo',properties:['openDirectory']});
  if(result.canceled)return;
  const src=result.filePaths[0];
  const tmp=root+'-import-'+Date.now();
  loading=true;
  try{
    if(await fs.readFile(join(src,'copia-completa.txt'),'utf8')!=='Gandeo Local - PostgreSQL 17')throw Error();
    await fs.access(join(src,'instance.json'));
    await fs.access(join(src,'postgres','PG_VERSION'));
    const confirm=await dialog.showMessageBox(win,{message:'¿Restaurar tu copia de seguridad?',detail:'Usa solo una copia propia de confianza y creada en el mismo sistema. No aceptes copias de otras personas.',buttons:['Cancelar','Restaurar'],defaultId:0,cancelId:0});
    if(confirm.response!==1)return;
    await fs.cp(src,tmp,{recursive:true,filter:async p=>{if((await fs.lstat(p)).isSymbolicLink())throw Error();return true;}});
    await fs.unlink(join(tmp,'copia-completa.txt'));
    await fs.rename(tmp,root);
    await fs.chmod(root,0o700).catch(()=>{});
    await fs.chmod(join(root,'instance.json'),0o600).catch(()=>{});
    status('Copia restaurada. Ya puedes abrir Gandeo Local.');
  }catch{status('No se pudo restaurar. Selecciona una copia válida.');}
  finally{finished();}
}
function open(){
  win=new BrowserWindow({width:1280,height:850,minWidth:750,minHeight:580,title:'Gandeo',
    backgroundColor:'#fbfaf6',webPreferences:{...prefs,preload:join(__dirname,'preload.cjs')}});
  const content=win.webContents;
  ipcMain.handle('gandeo:cloud',event=>{
    if(event.sender!==content||event.senderFrame!==content.mainFrame||!content.getURL().startsWith(origin+'/'))throw Error('origin');
    online();
  });
  ipcMain.handle('gandeo:assistant',async(event,action,id,input)=>{
    if(event.sender!==content||event.senderFrame!==content.mainFrame||!content.getURL().startsWith(origin+'/'))throw Error('origin');
    if(action==='status')return assistant.status(id);
    if(!new URL(content.getURL()).pathname.endsWith('/dashboard/settings/preferences'))throw Error('settings');
    if(action==='models')return assistant.models();
    if(action==='discover')return assistant.discover();
    if(action==='list')return assistant.listModels(input);
    if(action==='test')return assistant.testConnection(id,input);
    if(action==='update')return assistant.update(id,input);
    throw Error('action');
  });
  content.on('will-navigate',(event,url)=>{
    if(content.getURL()!==welcome)return;
    event.preventDefault();
    if(url==='gandeo://local/')void local();
    if(url==='gandeo://cloud/')online();
    if(url==='gandeo://restore/')void restore();
    if(url==='gandeo://transfer/')void migrate();
    if(url==='gandeo://update/')void updateNow();
  });
  allowWeb(content,origin);
  session.defaultSession.webRequest.onBeforeSendHeaders({urls:[origin+'/*']},(details,done)=>{
    if(services && details.webContentsId===content.id)details.requestHeaders['x-gandeo-desktop']=services.key;
    done({requestHeaders:details.requestHeaders});
  });
  win.on('close',event=>{if(loading){event.preventDefault();pendingQuit=true;}});
  win.on('closed',()=>app.quit());
  const menu=[{label:'Gandeo',submenu:[
    {label:'Inicio',click:home},
    {label:'Copiar explotación a Cloud…',click:migrate},
    {label:'Buscar actualizaciones…',click:updates},
    {label:'Abrir Gandeo Local',click:local},
    {label:'Abrir Gandeo Cloud',click:online},
    {type:'separator'},{label:'Guardar copia completa…',click:backup},
    {label:'Restaurar en equipo nuevo…',click:restore},
    {type:'separator'},{role:'quit'}]},
    {role:'editMenu'},{label:'Vista',submenu:[{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{role:'togglefullscreen'}]}];
  Menu.setApplicationMenu(Menu.buildFromTemplate(menu));
  void win.loadURL(welcome).then(()=>{
    if(pendingUpdate)showUpdateBanner(pendingUpdate);
  });
  win.webContents.on('did-finish-load',()=>{
    if(win.webContents.getURL()===welcome && pendingUpdate)showUpdateBanner(pendingUpdate);
  });
  if(app.isPackaged && process.env.GANDEO_NO_UPDATE_CHECK!=='1'){
    setTimeout(()=>void checkForUpdates({silent:true}),1500).unref?.();
  }
}
if(!app.requestSingleInstanceLock())app.quit();
else{
  app.on('second-instance',()=>win?.focus());
  app.on('before-quit',event=>{
    if(quitting)return;
    if(loading){event.preventDefault();pendingQuit=true;return;}
    if(!services)return;
    event.preventDefault();
    quitting=true;
    services.close().finally(()=>app.quit());
  });
  app.whenReady().then(open);
}
