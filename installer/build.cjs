const {join} = require('node:path');
const {build} = require('../desktop/node_modules/electron-builder');
const version = require('../desktop/node_modules/electron/package.json').version;
const signed=process.env.GANDEO_SIGNED==='1';
if(signed){
  const required=process.platform==='darwin'?['CSC_LINK','CSC_KEY_PASSWORD','APPLE_ID','APPLE_APP_SPECIFIC_PASSWORD','APPLE_TEAM_ID']:['WIN_CSC_LINK','WIN_CSC_KEY_PASSWORD'];
  if(required.some(key=>!process.env[key]))throw Error('Faltan certificados para firmar esta plataforma.');
}
build({projectDir:__dirname,publish:'never',config:{
  forceCodeSigning:signed,appId:'com.gandeo.personal',electronVersion:version,
  electronDist:join(__dirname,'../desktop/node_modules/electron/dist'),
  directories:{output:'dist'},electronLanguages:process.platform==='darwin'?['es','en']:['es','en-US'],compression:'maximum',npmRebuild:false,
  artifactName:'Gandeo-${version}-${os}-${arch}.${ext}',
  files:['main.cjs','preload.cjs','transfer.cjs','tables.json','connections.cjs','assistant.cjs','codex.json','database.cjs','legacy.json','server.cjs','storage.cjs','bootstrap.sql','welcome.html','icon.png','!node_modules/@embedded-postgres/**'],
  extraResources:[
    {from:'licenses',to:'licenses'},
    {from:'bundle',to:'bundle',filter:['web/**/*','migrations/**/*','native/**/*']},
    {from:'../LICENSE',to:'LICENSE.txt'},
    {from:'../desktop/support.json',to:'support.json'}
  ],
  mac:{target:'dmg',...(signed?{notarize:true,hardenedRuntime:true}:{identity:'-'}),icon:'icon.png',category:'public.app-category.business'},
  dmg:{title:'Gandeo',writeUpdateInfo:false},
  win:{target:'nsis',icon:'icon.png'},
  nsis:{oneClick:false,perMachine:false,allowToChangeInstallationDirectory:true,deleteAppDataOnUninstall:false,createDesktopShortcut:true},
  linux:{target:'AppImage',category:'Office',icon:'icon.png'},
}}).catch(e=>{console.error(e.message);process.exitCode=1;});
