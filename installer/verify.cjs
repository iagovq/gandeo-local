const {_electron}=require('playwright');
const {join}=require('node:path');
const fs=require('node:fs/promises');
const os=require('node:os');
const assert=require('node:assert/strict');
async function run(){
 const root=await fs.mkdtemp(join(os.tmpdir(),'gandeo-app-'));
 try{
 for(const first of [true,false]){
 const instance=await _electron.launch({
   executablePath:process.argv[2]||require('../desktop/node_modules/electron'),
   args:[...(process.argv[2]?[]:[__dirname]),'--user-data-dir='+root],timeout:30000,
 });
 instance.on('console',message=>console.log(message.text().slice(0,140)));
 try{
   const page=await instance.firstWindow();
   await page.locator('a[href="gandeo://local/"]').click();
   await page.locator('input[name=name]:visible').first().waitFor({timeout:150000});
   assert.equal(await page.evaluate(()=>typeof window.require),'undefined');
   assert.equal(await page.evaluate(()=>typeof window.gandeoDesktop?.assistant),'function');
   const menu=await instance.evaluate(({Menu})=>Menu.getApplicationMenu().items[0].submenu.items.map(item=>item.label));
   assert.ok(menu.includes('Copiar explotación a Cloud…'));
   const registered=await page.evaluate(async()=> (await navigator.serviceWorker.getRegistrations()).length);
   assert.equal(registered,0);
   if(first){
     // Simulate the worker installed by 0.3.0 without touching any real profile.
     await page.evaluate(async()=>{
       await navigator.serviceWorker.register('/sw.js',{scope:'/'});
       await navigator.serviceWorker.ready;
     });
   }
   if(!first){
     await page.waitForLoadState('networkidle');
     const form=page.locator('form:has(input[name=rega]):visible').first();
     for(const [name,value] of Object.entries({name:'Prueba local',rega:'ES270280000001',province:'Lugo',municipality:'Lugo'})){
       await form.locator('input[name='+name+']').fill(value);
     }
     await form.locator('button[type=submit]').click();
     await page.waitForURL(/dashboard\?farm=/);
     await page.getByText('Conecta tu modelo de IA para usar Gandiño').waitFor();
     await page.getByRole('button',{name:'Entrar en modo avanzado'}).click();
     await page.waitForURL(/mode=advanced/);
     await page.locator('#dashboard-tour-title').waitFor();
     await page.keyboard.press('Escape');
     const account=page.getByRole('button',{name:'Gandeo Local',exact:true}).first();
     await account.click();
     const panel=page.getByRole('menu').filter({hasText:'Datos guardados en este equipo'});
     await panel.getByText('Iniciar sesión en Gandeo Cloud').waitFor();
     assert.doesNotMatch(await page.locator('body').innerText(),/gandeo\.invalid|Cerrar sesión|Actualizar datos offline/);
     console.log('OK - menú local');
     await account.click();
     const dashboard=page.url();
     const launch=page.locator('button[data-dashboard-tour-target=gandino]:visible').first();
     await launch.click();
     const disabled=page.getByRole('dialog',{name:'El chat de Gandiño está desactivado'});
     await disabled.getByText('Ir a ajustes').click();
     await page.waitForURL(/settings\/preferences.*#gandino/);
     const settings=page.locator('#gandino');
     await settings.getByText('Chat desactivado').waitFor();
     assert.ok(await settings.getByText('Conectar ChatGPT').isDisabled());
     console.log('OK - Gandiño desactivado y acceso a ajustes');
     // Fake loopback service, temporary farm only. Never connect to a real model in tests.
     const mock=require('node:http').createServer((req,res)=>{
       const model={name:'gandeo-test',details:{format:'gguf'}};
       const result=req.url==='/v1/models'?{data:[{id:'modelo-compatible'}]}:
         req.url==='/v1/chat/completions'?{choices:[{finish_reason:'stop',message:{role:'assistant',content:'Respuesta compatible'}}]}:
         req.url==='/api/tags'?{models:[model]}:req.url==='/api/show'?model:
         {done:true,message:{role:'assistant',content:'Respuesta de prueba local'}};
       res.writeHead(200,{'Content-Type':'application/json'});
       res.end(JSON.stringify(result));
     });
     await new Promise((resolve,reject)=>mock.once('error',reject).listen(11434,'127.0.0.1',resolve));
     try{
       await settings.getByRole('combobox').first().click();
       await page.getByRole('option',{name:'Ollama'}).click();
       await settings.getByText('Usar modelo').click();
       await settings.getByText('Desconectar').waitFor();
       await page.reload();
       await settings.getByText('Abrir chat').click();
       const chat=page.locator('#gandeo-assistant-panel');
       await chat.locator('textarea').first().waitFor();
       assert.equal(await chat.locator('fieldset').count(),0);
       await chat.locator('textarea').first().fill('Prueba local');
       await chat.locator('textarea').first().press('Enter');
       await chat.getByText('Respuesta de prueba local').waitFor();
       await page.reload();
       await settings.getByText('Desconectar').click();
       await settings.getByText('Chat desactivado').waitFor();
       await settings.getByRole('combobox').first().click();
       await page.getByRole('option',{name:'IA local',exact:true}).click();
       await settings.getByText(/Servidores detectados/).waitFor();
       await settings.getByRole('button',{name:/Ollama/}).click();
       await settings.getByText('Probar conexión').click();
       await settings.getByText('Guardar',{exact:true}).click();
       await settings.getByText('Desconectar').waitFor();
       await page.reload();
       await settings.getByText('Abrir chat').click();
       await chat.locator('textarea').first().fill('Prueba compatible');
       await chat.locator('textarea').first().press('Enter');
       await chat.getByText('Respuesta compatible').waitFor();
       await page.reload();
       await settings.getByText('Desconectar').click();
       await settings.getByText('Chat desactivado').waitFor();
       console.log('OK - detección y chat con API compatible');
       await page.goto(dashboard);
       await launch.click();
       await page.waitForURL(/settings\/preferences.*#gandino/);
       await settings.getByText('Chat desactivado').waitFor();
       assert.equal(await disabled.count(),0);
       console.log('OK - modelo simulado, reapertura, chat y desconexión');
     }finally{mock.closeAllConnections();mock.close();}
     await page.goto(dashboard.replace('dashboard?', 'dashboard/settings/developer?'));
     await page.getByRole('button',{name:'Generar nueva clave API'}).click();
     const name=page.getByPlaceholder('Aplicación externa…');
     await name.fill('Prueba de portapapeles');
     await name.locator('xpath=ancestor::form').locator('button[type=submit]').click();
     const key=page.locator('code').filter({hasText:'gandeo_mcp_'}).first();
     await key.waitFor();
     const token=await key.innerText();
     const prompt=page.getByLabel('Prompt listo para conectar tu IA');
     const config=page.locator('details:has(textarea)').first();
     await config.locator('summary').click();
     const values=[['Copiar',token,'Copiado'],['Copiar prompt',await prompt.inputValue(),'Prompt copiado'],['Copiar configuración',await config.locator('textarea').inputValue(),'Configuración copiada']];
     const endpoint=new URL('http://127.0.0.1:3267/api/mcp');
     const farmId=new URL(dashboard).searchParams.get('farm');
     const headers={Authorization:'Bearer '+token};
     const json=JSON.parse(values[2][1]).mcpServers['gandeo-local'];
     assert.equal(json.url,endpoint.href);
     assert.ok(json.headers.Authorization===headers.Authorization);
     assert.ok(values[1][1].includes(endpoint.href) && !values[1][1].includes('app.gandeo.com'));
     assert.equal((await fetch(endpoint)).status,401);
     assert.equal((await fetch(endpoint,{headers:{...headers,Origin:'https://example.invalid'}})).status,403);
     assert.equal((await fetch(new URL('/es/dashboard',endpoint),{headers})).status,403);
     assert.equal((await fetch(endpoint,{headers:{Authorization:'Bearer gandeo_mcp_'+'0'.repeat(64)}})).status,401);
     const {Client}=require('@modelcontextprotocol/sdk/client/index.js');
     const {SSEClientTransport}=require('@modelcontextprotocol/sdk/client/sse.js');
     const {StreamableHTTPClientTransport}=require('@modelcontextprotocol/sdk/client/streamableHttp.js');
     for(const Transport of [StreamableHTTPClientTransport,SSEClientTransport]){
       const client=new Client({name:'gandeo-test',version:'1.0'});
       const transport=new Transport(endpoint,{requestInit:{headers}});
       try{
         await client.connect(transport,{timeout:15000});
         const access=await client.callTool({name:'describe_access',arguments:{}});
         const data=JSON.parse(access.content[0].text);
         assert.equal(data.access_level,'read');
         assert.equal(data.farm_id,farmId);
         assert.equal(data.can_create,false);
         const result=await client.callTool({name:'get_farm_snapshot',arguments:{farm_id:farmId,limit_per_table:1}});
         const snapshot=JSON.parse(result.content[0].text);
         assert.ok(Array.isArray(snapshot.animals));
         assert.equal(snapshot.farms[0].id,farmId);
         console.log('OK - MCP',Transport.name,'describe_access y get_farm_snapshot');
       }finally{await client.close();}
     }
     await instance.evaluate(async({clipboard})=>{globalThis.previousClipboard=await clipboard.readText();});
     try{
       for(const [label,value,success] of values){
         assert.equal(value.includes(token),true);
         await instance.evaluate(({app,BrowserWindow})=>{
           app.focus({steal:true});
           BrowserWindow.getAllWindows()[0].focus();
         });
         await page.bringToFront();
         await page.waitForFunction(()=>document.hasFocus());
         await page.getByRole('button',{name:label,exact:true}).click();
         await page.getByRole('button',{name:success,exact:true}).waitFor({timeout:5000});
         const matches=await instance.evaluate(async({clipboard},expected)=>(await clipboard.readText()).replaceAll('\r\n','\n')===expected,value);
         assert.ok(matches,label);
         console.log('OK - '+label);
       }
     }finally{
       await instance.evaluate(async({clipboard})=>{await clipboard.writeText(globalThis.previousClipboard);delete globalThis.previousClipboard;});
     }
     await page.reload();
     await page.getByRole('button',{name:'Revocar',exact:true}).click();
     const dialog=page.getByRole('dialog',{name:/revocar esta clave/});
     await dialog.getByRole('button',{name:'Revocar',exact:true}).click();
     await dialog.waitFor({state:'hidden'});
     assert.equal((await fetch(endpoint,{headers})).status,401);
     console.log('OK - clave temporal revocada');
   }
   console.log('OK - ventana local y panel',first?'inicio':'reapertura');
 }finally{await instance.close();}
 }
 }finally{await fs.rm(root,{recursive:true,force:true});}
}
run().catch(error=>{console.error(error.message.slice(0,300));process.exitCode=1;});
