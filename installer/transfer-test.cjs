const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {randomUUID}=require('node:crypto');
const {database}=require('./database.cjs');
const {snapshot}=require('./transfer.cjs');
async function run(){
 const base=await fs.mkdtemp(join(tmpdir(),'gandeo-transfer-'));
 const db=await database(join(__dirname,'bundle'),base);
 try{
 const c=await db.pool.connect();
 try{
 const account=db.user.id;
 const id=randomUUID(),lot=randomUUID();
 const farm={id,name:'Prueba',rega:'ES270280000101',farm_type:'beef_cattle'};
 await c.query("insert into public.farms(id,name,rega,created_by,farm_type) values ($1,$2,$3,$4,$5)",[id,farm.name,farm.rega,account,farm.farm_type]);
 await c.query("insert into public.lots(id,farm_id,name,created_by) values ($1,$2,'Primero',$3)",[lot,id,account]);
 await c.query("insert into public.animals(farm_id,ear_tag,sex,status,lot_id,created_by) values ($1,'ES000000000001','female','active',$2,$3)",[id,lot,account]);
 await assert.rejects(snapshot(db,randomUUID()),/missing/);
 const copy=await snapshot(db,id);
 assert.equal(copy.data.tables.animals[0].created_by,account);
 assert.equal(copy.data.tables.animals[0].lot_id,lot);
 console.log('OK - copia local para traslado');
 }finally{c.release();}
 }finally{await db.close();await fs.rm(base,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
