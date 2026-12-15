const {app,BrowserWindow,session,shell} = require('electron');
const {join} = require('node:path');
const origin = 'http://127.0.0.1:3167';

app.setName('Gandeo Local');
app.setPath('userData',join(app.getPath('appData'),'Gandeo Personal - Interfaz'));
app.whenReady().then(async () => {
  const local = session.defaultSession;
  local.setPermissionRequestHandler((wc,permission,done,details) => {
    done(wc.getURL().startsWith(origin+'/') && permission === 'media' && details.mediaTypes?.every(type=>type==='audio'));
  });
  const window = new BrowserWindow({
    title:'Gandeo Local',width:1360,height:890,minWidth:720,minHeight:560,
    icon:join(__dirname,'ui','icon.png'),backgroundColor:'#fbfaf6',
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false},
  });
  const content = window.webContents;
  for (const event of ['will-navigate','will-redirect']) {
    content.on(event,(e,url) => {
      if (url.startsWith(origin+'/')) return;
      e.preventDefault();
      if (url.startsWith('https://')) shell.openExternal(url);
    });
  }
  content.setWindowOpenHandler(({url}) => {
    if (url.startsWith(origin+'/')) { void content.loadURL(url); }
    else if (url.startsWith('https://')) shell.openExternal(url);
    return {action:'deny'};
  });
  await window.loadURL(origin+'/es/dashboard');
});
app.on('window-all-closed',()=>app.quit());
