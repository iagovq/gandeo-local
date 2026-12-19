const http = require('node:http');
const {basename,dirname,join} = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {randomBytes,createHash,createHmac,timingSafeEqual} = require('node:crypto');
const safeEqual = (a,b) => typeof a === 'string' && typeof b === 'string' && timingSafeEqual(
  createHash('sha256').update(a).digest(),
  createHash('sha256').update(b).digest(),
);
const {setTimeout:delay} = require('node:timers/promises');
const {database,freePort,host} = require('./database.cjs');
const {storage} = require('./storage.cjs');
const origin = 'http://127.0.0.1:3267';
const api = 'http://127.0.0.1:3268';
const nonce = () => randomBytes(32).toString('hex');
function jwt(secret,claims) {
  const part=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const message=part({alg:'HS256',typ:'JWT'})+'.'+part({...claims,exp:Math.floor(Date.now()/1000)+31536000});
  return message+'.'+createHmac('sha256',secret).update(message).digest('base64url');
}
async function ready(proc,url,headers,check) {
  for(let i=0;i<600;i++){
    if(proc.exitCode!==null || proc.signalCode) throw Error('Se cerró un servicio local.');
    try{
      const response=await fetch(url,{headers,signal:AbortSignal.timeout(2000),redirect:'manual'});
      if(await check(response))return;
    } catch { /* Wait for the loopback socket. */ }
    await delay(40);
  }
  throw Error('No se pudo iniciar el servicio en '+url);
}
async function start(bundle,root,notice=()=>{},assistant) {
  const stop=[];
  async function close(){
    while(stop.length) await stop.pop()();
  }
  const baseEnv=Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    /^(PATH|HOME|USER|USERPROFILE|APPDATA|LOCALAPPDATA|TEMP|TMP|TMPDIR|SystemRoot|COMSPEC|PATHEXT|LANG|SHELL|TERM|WINDIR|NUMBER_OF_PROCESSORS)$/i.test(name)));
  function launch(bin,args,env,cwd){
    const proc=spawn(bin,args,{cwd,env:{...baseEnv,...env},windowsHide:true,stdio:['ignore','ignore','pipe']});
    proc.stderr.on('data',data=>{if(process.env.GANDEO_DEV_LOG==='1')process.stderr.write(data);});
    proc.on('error',()=>{});
    stop.push(async()=>{
      if(proc.exitCode===null && !proc.signalCode){
        const exited=once(proc,'exit');
        proc.kill();
        await Promise.race([exited,delay(4000,undefined,{ref:false})]);
        if(proc.exitCode===null && !proc.signalCode)proc.kill('SIGKILL');
      }
    });
    return proc;
  }
  try{
    notice('Abriendo los datos de este equipo…');
    const secret=nonce(),password=nonce(),key=nonce(),probe=nonce();
    const serviceToken=jwt(secret,{role:'service_role'});
    // The macOS helper has LSUIElement, so starting Next cannot activate a second Dock app.
    const name=basename(process.execPath)+' Helper';
    const helper=process.platform==='darwin' && process.versions.electron
      ? join(dirname(process.execPath),'../Frameworks',name+'.app','Contents/MacOS',name)
      : process.execPath;
    // Start Next.js in parallel with PostgreSQL/PostgREST to cut cold startup time.
    const web=launch(helper,['server.js'],{
      GANDEO_CODEX_BIN:join(root,'..','Codex'),UV_THREADPOOL_SIZE:'4',ELECTRON_RUN_AS_NODE:'1',NODE_ENV:'production',PORT:'3267',HOSTNAME:host,GANDEO_LOCAL:'1',NEXT_TELEMETRY_DISABLED:'1',
      GANDEO_READY_NONCE:probe,GANDEO_DESKTOP_TOKEN:key,GANDEO_SESSION_PASSWORD:password,SUPABASE_SERVICE_ROLE_KEY:serviceToken,
      BILLING_INTERNAL_ACCESS_EMAILS:'local@gandeo.invalid',
      NEXT_PUBLIC_SUPABASE_URL:api,NEXT_PUBLIC_SUPABASE_ANON_KEY:'gandeo-local',
      NEXT_PUBLIC_APP_URL:origin,NEXT_PUBLIC_SITE_URL:origin
    },join(bundle,'web'));
    const webReady=ready(web,origin+'/api/desktop/ready',{},async r=>r.ok && await r.text()===probe);
    webReady.catch(()=>{});
    const db=await database(bundle,root);
    stop.push(db.close);
    const user={...db.user,role:'authenticated',aud:'authenticated',user_metadata:{},app_metadata:{provider:'email'}};
    const userToken=jwt(secret,{role:user.role,sub:user.id,email:user.email,aud:user.aud});
    const restPort=await freePort();
    const rest=launch(db.bin('postgrest'),[],{
      PGRST_DB_URI:db.uri,PGRST_DB_SCHEMAS:'public',PGRST_DB_EXTRA_SEARCH_PATH:'public,extensions',
      PGRST_JWT_SECRET:secret,PGRST_SERVER_HOST:host,PGRST_SERVER_PORT:String(restPort),GHCRTS:'-N2',PGRST_DB_POOL:'12',PGRST_DB_POOL_MAX_IDLETIME:'60',PGRST_LOG_LEVEL:'error'
    },root);
    await ready(rest,'http://'+host+':'+restPort+'/farms?select=id&limit=1',{Authorization:'Bearer '+serviceToken},r=>r.ok);
    const restAgent=new http.Agent({keepAlive:true,maxSockets:32,keepAliveMsecs:30000});
    stop.push(async()=>{restAgent.destroy();});
    const gateway=http.createServer(async(req,res)=>{
      try{
        if(req.headers.host!=='127.0.0.1:3268') {res.writeHead(403).end();return;}
        const url=new URL(api+req.url);
        const auth=req.headers.authorization;
        const isUser=safeEqual(auth,'Bearer '+userToken);
        const admin=safeEqual(auth,'Bearer '+serviceToken);
        if(assistant && admin && req.method==='POST' && url.pathname==='/internal/assistant'){
          const profile=await assistant.credentials(url.searchParams.get('farm'),url.searchParams.get('revision')).catch(()=>null);
          res.writeHead(profile?200:409,{'Content-Type':'application/json','Cache-Control':'no-store'});
          res.end(JSON.stringify(profile));
          return;
        }
        if(url.pathname.startsWith('/rest/v1/') && (isUser||admin)){
          const upstream=http.request({hostname:host,port:restPort,agent:restAgent,path:req.url.slice(8),method:req.method,
            headers:{...req.headers,host:host+':'+restPort}},reply=>{res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);});
          upstream.on('error',()=>res.destroy());
          req.pipe(upstream);
          return;
        }
        const chunks=[];
        let size=0;
        for await(const chunk of req){
          size+=chunk.length;
          if(size>53*1024*1024){res.writeHead(413).end();return;}
          chunks.push(chunk);
        }
        const request=new Request(url,{method:req.method,headers:req.headers,body:size ? Buffer.concat(chunks) : undefined});
        let response;
        if(url.pathname.startsWith('/storage/v1/object/')) response=await storage(db,secret,userToken,serviceToken,request);
        else if(url.pathname==='/auth/v1/token' && req.method==='POST' && safeEqual((await request.json()).password,password)) {
          response=Response.json({access_token:userToken,refresh_token:nonce(),expires_in:31536000,token_type:'bearer',user});
        } else if((url.pathname==='/auth/v1/user' && isUser) || (admin && url.pathname==='/auth/v1/admin/users/'+user.id)) response=Response.json(user);
        else if(url.pathname==='/auth/v1/logout' && isUser) response=new Response(null,{status:204});
        else response=Response.json({message:'Sesión local no disponible'},{status:401});
        res.writeHead(response.status,Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));
      }catch{res.writeHead(400).end();}
    });
    gateway.listen(3268,host);
    await once(gateway,'listening');
    stop.push(async()=>{gateway.closeAllConnections();gateway.close();});
    notice('Preparando el panel de Gandeo…');
    await webReady;
    return {origin,key,close,db,userToken,serviceToken};
  }catch(error){await close();throw error;}
}
module.exports={start,origin};
