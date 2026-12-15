const {app,BrowserWindow,Menu,dialog,session,shell,ipcMain} = require('electron');
const {join,resolve} = require('node:path');
const fs = require('node:fs/promises');
const {pathToFileURL} = require('node:url');
const {start,origin}=require('./server.cjs');
const cloud='https://app.gandeo.com';
const bundle=app.isPackaged?join(process.resourcesPath,'bundle'):join(__dirname,'bundle');
const root=join(app.getPath('userData'),'Datos');
const assistant=require('./assistant.cjs').assistantProfiles(join(root,'..','Gandino'),require('electron').safeStorage,connect);
const welcome=pathToFileURL(join(__dirname,'welcome.html')).href;
app.commandLine.appendSwitch('js-flags','--optimize-for-size --max-semi-space-size=4');
app.commandLine.appendSwitch('disk-cache-size','16777216');
app.commandLine.appendSwitch('disable-features','BackForwardCache');
// Preserve WebGL for maps on machines with integrated graphics.
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');
const prefs={sandbox:true,contextIsolation:true,nodeIntegration:false};
let win,services,loading=false,quitting=false,pendingQuit=false;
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
async function updates(){
  const url='https://github.com/iagovq/gandeo-local/releases';
  try{
    const response=await fetch('https://api.github.com/repos/iagovq/gandeo-local/releases?per_page=20',{signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error();
    const releases=await response.json();
    const newest=releases.find(r=>!r.draft && /^v[0-9]+\.[0-9]+\.[0-9]+$/.test(r.tag_name));
    const version=newest.tag_name.slice(1);
    if(version.localeCompare(app.getVersion(),'en',{numeric:true})<=0)return dialog.showMessageBox(win,{message:'Gandeo '+app.getVersion()+' está actualizado.'});
    const suffix=process.platform==='darwin'?'mac-'+process.arch+'.dmg':process.platform==='win32'?'win-x64.exe':'linux-x86_64.AppImage';
    const name='Gandeo-'+version+'-'+suffix;
    if(!newest.assets.some(a=>a.name===name))throw Error();
    const result=await dialog.showMessageBox(win,{message:'Gandeo '+version+' disponible',detail:'Guarda una copia antes de instalar. '+(newest.prerelease?'Versión de prueba.':''),buttons:['Ahora no','Descargar para este equipo'],cancelId:0});
    if(result.response===1)await shell.openExternal('https://github.com/iagovq/gandeo-local/releases/download/v'+version+'/'+name);
  }catch{await shell.openExternal(url);}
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
  void win.loadURL(welcome);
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
