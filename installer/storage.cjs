const {createHash,createHmac,timingSafeEqual} = require('node:crypto');
const safeEqual = (a,b) => typeof a === 'string' && typeof b === 'string' && timingSafeEqual(
  createHash('sha256').update(a).digest(),
  createHash('sha256').update(b).digest(),
);
async function storage(db,secret,userToken,serviceToken,request) {
  const url = new URL(request.url);
  const parts = url.pathname.slice('/storage/v1/object/'.length).split('/').map(decodeURIComponent);
  const op = ['sign','list','authenticated'].includes(parts[0]) ? parts.shift() : 'file';
  const bucket = parts.shift();
  const name = parts.join('/');
  const args = [bucket,name];
  const auth = request.headers.get('authorization');
  const role = safeEqual(auth, 'Bearer '+userToken) ? 'authenticated' : safeEqual(auth, 'Bearer '+serviceToken) ? 'service_role' : null;
  const signed = op==='sign' && request.method==='GET';
  const signature = expires => createHmac('sha256',secret).update(JSON.stringify([bucket,name,expires])).digest('hex');
  if (signed) {
    const [expires,mac] = (url.searchParams.get('token') || '').split('.');
    const expiresNum = Number(expires);
    if (!Number.isFinite(expiresNum) || expiresNum < Date.now() || !safeEqual(signature(expires), mac)) return new Response(null,{status:403});
  } else if (!role) return new Response(null,{status:401});
  const client=await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE '+(signed?'service_role':role));
    await client.query("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:db.user.id,email:db.user.email,role})]);
    let response;
    if (op==='list' && request.method==='POST') {
      const {prefix='',offset=0,limit=100}=await request.json();
      const base = prefix ? prefix.replace(/\/$/,'')+'/' : '';
      const {rows}=await client.query(`SELECT DISTINCT split_part(substr(name,length($2)+1),'/',1) AS name,
        CASE WHEN strpos(substr(name,length($2)+1),'/')=0 THEN id END AS id
        FROM storage.objects WHERE bucket_id=$1 AND starts_with(name,$2) ORDER BY 1 LIMIT $3 OFFSET $4`,[bucket,base,limit,offset]);
      response=Response.json(rows);
    } else if(request.method==='DELETE' && !name) {
      const {prefixes}=await request.json();
      const {rows}=await client.query('DELETE FROM storage.objects WHERE bucket_id=$1 AND name=ANY($2) RETURNING id,name',[bucket,prefixes]);
      response=Response.json(rows);
    } else if (op==='sign' && request.method==='POST') {
      const result=await client.query('SELECT id FROM storage.objects WHERE bucket_id=$1 AND name=$2',args);
      if(!result.rowCount) throw Error('missing');
      const expires=String(Date.now()+Math.min(86400,(await request.json()).expiresIn)*1000);
      response=Response.json({signedURL:'/object/sign/'+bucket+'/'+name+'?token='+expires+'.'+signature(expires)});
    } else if (request.method==='GET') {
      const {rows:[file]}=await client.query('SELECT original,mime FROM storage.objects WHERE bucket_id=$1 AND name=$2',args);
      if(!file) throw Error('missing');
      const headers = {'Content-Type':file.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'none'; sandbox"};
      if(url.searchParams.has('download')) headers['Content-Disposition']="attachment; filename*=UTF-8''"+encodeURIComponent(url.searchParams.get('download')||'documento');
      response=new Response(file.original,{headers});
    } else if(request.method==='POST' && op==='file' && name) {
      const multipart=request.headers.get('content-type')?.startsWith('multipart/');
      const file=multipart ? [...(await request.formData()).values()].find(v=>typeof v!=='string') : await request.blob();
      const {rows:[policy]}=await client.query('SELECT * FROM storage.buckets WHERE id=$1',[bucket]);
      const mime=file?.type || 'application/octet-stream';
      if(!policy || !file?.size || file.size>Number(policy.file_size_limit) || (policy.allowed_mime_types && !policy.allowed_mime_types.includes(mime))) throw Error('invalid');
      const {rows:[row]}=await client.query('INSERT INTO storage.objects(bucket_id,name,owner,mime,original) VALUES ($1,$2,$3,$4,$5) RETURNING id',
        [...args,db.user.id,mime,Buffer.from(await file.arrayBuffer())]);
      response=Response.json({Id:row.id,Key:bucket+'/'+name});
    } else throw Error('invalid');
    await client.query('COMMIT');
    return response;
  } catch (error) {
    if(process.env.GANDEO_DEV_LOG==='1') console.error(error.message);
    await client.query('ROLLBACK');
    return Response.json({message:'Archivo local no disponible'},{status:400});
  } finally {client.release();}
}
module.exports={storage};
