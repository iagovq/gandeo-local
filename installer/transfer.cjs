const tables=require('./tables.json');
const {createHash}=require('node:crypto');

async function snapshot(db,id){
 const client=await db.pool.connect();
 try{
  await client.query('begin isolation level repeatable read read only');
  const {rows:[farm]}=await client.query(`select f.id,f.name,f.province,f.rega,f.municipality,f.farm_type,f.province_code,f.municipality_code,f.island_code,
   s.dairy_processing_enabled,s.milk_recording_mode,s.default_milk_unit from farms f left join farm_production_settings s on s.farm_id=f.id
   where f.id=$1 and f.created_by=$2 and f.deleted_at is null`,[id,db.user.id]);
  if(!farm)throw Error('missing');
  const rows={};
  let bytes=0;
  for(const name of tables){
   const {rows:[result]}=await client.query('select json_agg(r order by to_jsonb(r)->>\'id\')::text as data from public."'+name+'" r where farm_id=$1',[id]);
   if(!result.data)continue;
   bytes+=Buffer.byteLength(result.data);
   if(bytes>3900000)throw Error('large');
   rows[name]=JSON.parse(result.data);
  }
  const files=[];
  for(const t of ['document_files','animal_photos','evidence_assets']){
   for(const r of rows[t]??[]){
    const bucket=t==='animal_photos'?'animal-photos':'farm-documents';
    const path=r.storage_path;
    if(!path.startsWith('farms/'+id+'/')||path.includes('..'))throw Error('file');
    const {rows:[meta]}=await client.query('select octet_length(original) as size,mime from storage.objects where bucket_id=$1 and name=$2',[bucket,path]);
    if(!meta||meta.size!==Number(r.size_bytes))throw Error('file');
    files.push({bucket,path,...meta});
   }
  }
  await client.query('commit');
  return {data:{version:1,farm,tables:rows},files};
 }catch(e){await client.query('rollback');throw e;}
 finally{client.release();}
}

async function transfer({win,dialog,cloud,session,db,online}){
 const accountSession=session.fromPartition('persist:gandeo-cloud');
 async function send(data){
   const res=await accountSession.fetch(cloud+'/api/desktop/transfer',{method:'POST',credentials:'include',redirect:'error',
     headers:{Origin:cloud,'Content-Type':'application/json','x-gandeo-transfer':'1'},body:JSON.stringify(data),signal:AbortSignal.timeout(60000)});
   if(!res.ok)throw Error(String(res.status));
   return res.json();
 }
 const info=message=>dialog.showMessageBox(win,{message,buttons:['Aceptar']});
 const {rows}=await db.pool.query('select id,name,rega from farms where created_by=$1 and deleted_at is null order by name',[db.user.id]);
 if(!rows.length)return info('Primero crea una explotación en este equipo.');
 const choice=await dialog.showMessageBox(win,{message:'¿Qué explotación quieres copiar a Cloud?',buttons:['Cancelar',...rows.map(f=>f.name+' - '+f.rega)],cancelId:0,defaultId:0});
 if(!choice.response)return;
 const farm=rows[choice.response-1];
 let partial=false;
 try{
  const account=await send({action:'account'});
  if(!account.email||!account.user)throw Error('401');
  const {data,files}=await snapshot(db,farm.id);
  const count=Object.values(data.tables).reduce((sum,list)=>sum+list.length,0);
  const digest=createHash('sha256').update(JSON.stringify(data)).digest('hex');
  const confirm=await dialog.showMessageBox(win,{message:'Copiar '+farm.name+' a '+account.email+'?',detail:
   farm.rega+' - '+count+' registros - '+(data.tables.animals?.length??0)+' animales - '+files.length+' archivos.\n\nSe copiarán los registros compatibles de gestión ganadera y los originales. Quedan fuera las cuentas, permisos, integraciones, contabilidad avanzada, chats y preferencias. No se contrata ningún plan ni se sincronizan cambios posteriores. Tu copia local se conserva.',
   buttons:['Cancelar','Copiar a Cloud'],cancelId:0,defaultId:0});
  if(confirm.response!==1)return;
  const auth={user:account.user,id:farm.id,confirm:true,digest};
  const result=await send({...auth,action:'copy',snapshot:data});
  if(!result.copied&&!result.resumed)throw Error('409');
  partial=true;
  for(const file of files){
   const target=await send({...auth,action:'original',...file});
   if(target.exists)continue;
   const dest=new URL(target.url);
   if(dest.protocol!=='https:'||!dest.hostname.endsWith('.supabase.co')||!dest.pathname.startsWith('/storage/v1/object/upload/sign/'))throw Error('upload');
   const {rows:[object]}=await db.pool.query('select original from storage.objects where bucket_id=$1 and name=$2',[file.bucket,file.path]);
   if(object?.original.length!==file.size)throw Error('file');
   const upload=await fetch(dest,{method:'PUT',body:object.original,redirect:'error',headers:{Origin:cloud,'Content-Type':file.mime,'x-upsert':'false'},signal:AbortSignal.timeout(180000)});
   if(!upload.ok)throw Error('upload');
  }
  await info(result.resumed?'La copia existente se ha comprobado. No se han sobrescrito registros.':'Copia completada. Comprueba los registros y documentos en Cloud.');
  online();
 }catch(e){
  if(e.message==='401'||e.message==='402'){
   await info('Entra en tu cuenta de Cloud con un plan de titular y vuelve a elegir Copiar a Cloud.');
   online();return;
  }
  await info(partial?'Quedan archivos pendientes. Repite la operación sin modificar la explotación para continuar.':
   e.message==='large'||e.message==='413'?'El conjunto supera el límite de esta versión. Los datos se conservan en este equipo.':
   e.message==='409'?'Revisa si la explotación ya existe en Cloud o contiene datos incompatibles. No se ha sobrescrito ninguna explotación.':
   'No se ha podido confirmar la copia. Revisa la conexión y los documentos originales. Tus datos locales se conservan.');
 }
}
module.exports={transfer,snapshot};
