const {contextBridge,ipcRenderer}=require('electron');
if(location.origin==='http://127.0.0.1:3267'){
 contextBridge.exposeInMainWorld('gandeoDesktop',{cloud:()=>ipcRenderer.invoke('gandeo:cloud'),assistant:(action,id,input)=>ipcRenderer.invoke('gandeo:assistant',action,id,input)});
}
