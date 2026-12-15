const {join}=require('node:path');
const {start}=require('./server.cjs');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {tmpdir}=require('node:os');
const {createClient}=require('@supabase/supabase-js');
async function run(){
 const root=await fs.mkdtemp(join(tmpdir(),'gandeo-test-'));
 const app=await start(join(__dirname,'bundle'),root,console.log);
 try{
 const {origin,key}=app;
 const browser=await chromium.launch(process.env.CI ? {} : {channel:'chrome'});
 try{
 const page=await browser.newPage();
 page.setDefaultTimeout(30000);
 await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin===origin) return route.continue({headers:{...route.request().headers(),'x-gandeo-desktop':key}});
   if(url.hostname==='127.0.0.1')return route.continue();
   return route.abort();
 });
 assert.equal((await fetch(origin+'/es/dashboard')).status,403);
 await page.goto(origin+'/api/desktop/session');
 console.log('Inicio',page.url(),(await page.locator('body').innerText()).slice(0,100));
 const form=page.locator('form:has(input[name=rega]):visible').first();
 await form.waitFor();
 await page.waitForLoadState('networkidle');
 await form.locator('input[name=name]').fill('Prueba de instalación');
 await form.locator('input[name=rega]').fill('ES270280000001');
 await form.locator('input[name=province]').fill('Lugo');
 await form.locator('input[name=municipality]').fill('Lugo');
 await form.locator('button[type=submit]').click();
 await page.waitForURL(/dashboard\?farm=/).catch(async error=>{
    console.error(page.url(),(await page.locator('body').innerText()).slice(0,600));
    throw error;
 });
 const id=new URL(page.url()).searchParams.get('farm');
 assert.ok(id);
 const client=createClient('http://127.0.0.1:3268',app.userToken,{auth:{persistSession:false}});
 const bucket=client.storage.from('farm-documents');
 const record=await client.from('documents').insert({farm_id:id,uploaded_by:app.db.user.id,title:'Original'}).select('id').single();
 assert.equal(record.error,null);
 const path='farms/'+id+'/documents/'+record.data.id+'/prueba.pdf';
 const bytes=Buffer.from('%PDF-1.4\n%%EOF');
 const uploaded=await bucket.upload(path,bytes,{contentType:'application/pdf'});
 assert.equal(uploaded.error,null);
 const signed=await bucket.createSignedUrl(path,600);
 assert.equal(signed.error,null);
 assert.deepEqual(Buffer.from(await (await fetch(signed.data.signedUrl)).arrayBuffer()),bytes);
 console.log('OK - alta y original');
 } finally{await browser.close();}
 }finally{await app.close();}
 const reopened=await start(join(__dirname,'bundle'),root);
 try{
    const rows=await reopened.db.pool.query('SELECT original FROM storage.objects');
    assert.equal(rows.rows[0].original.toString(),'%PDF-1.4\n%%EOF');
    console.log('OK - datos después de reiniciar');
 }finally{await reopened.close();await fs.rm(root,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e.message.slice(0,400));process.exitCode=1;});
