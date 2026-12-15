const fs = require('node:fs/promises');
const {join} = require('node:path');
const {randomUUID} = require('node:crypto');

const endpoints = new Map([
  ['openai','https://api.openai.com/v1/models'],
  ['anthropic','https://api.anthropic.com/v1/models'],
  ['gemini','https://generativelanguage.googleapis.com/v1beta/models'],
]);

async function request(url, options = {}) {
  const response = await fetch(url, {...options, redirect:'error', signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error('provider');
  return response.json();
}

const localPorts = [1234,1337,8080,8000,11434];

function compatibleBase(provider, address) {
  if (typeof address !== 'string' || address.length > 512) throw Error('address');
  const url = new URL(address);
  if (url.username || url.password || url.search || url.hash || !/^https?:$/.test(url.protocol)) throw Error('address');
  const host = url.hostname.toLowerCase();
  const loopback = ['localhost','127.0.0.1','[::1]'].includes(host);
  const blockedRemoteHost = loopback || host === '0.0.0.0' || host === '[::]' || host.startsWith('127.') || host.startsWith('169.254.') || host.startsWith('[fe80:');
  if (provider === 'local') {
    if (!loopback || ['3267','3268','3167','3168'].includes(url.port)) throw Error('local');
    if (host === 'localhost' && url.protocol === 'http:') url.hostname='127.0.0.1';
  } else if (provider !== 'remote' || blockedRemoteHost || url.protocol !== 'https:') throw Error('https');
  const path = url.pathname.replace(/\/+$/, '').replace(/\/(models|chat\/completions)$/, '');
  return url.origin+(path || '/v1');
}

function compatibleOptions({provider,address,key,consent}) {
  if (provider==='remote' && !consent) throw Error('consent');
  if (key && (typeof key!=='string' || !/^[!-~]{1,512}$/.test(key))) throw Error('key');
  const base = compatibleBase(provider,address);
  return {base,headers:key?{Authorization:'Bearer '+key}:{}};
}

async function listModels(input, timeout=10000) {
  const {base,headers}=compatibleOptions(input);
  const response=await fetch(base+'/models',{headers,redirect:'error',signal:AbortSignal.timeout(timeout)});
  if (!response.ok) throw Error('models');
  const {data}=await response.json();
  if (!Array.isArray(data)) throw Error('models');
  return data.map(item=>item?.id).filter(id=>typeof id==='string' && id.length>0 && id.length<=256 &&
    !(input.provider==='local' && /(?:-|:)cloud$/i.test(id))).slice(0,500);
}

async function discover() {
  const results=await Promise.all(localPorts.map(async port=>{
    const address='http://127.0.0.1:'+port+'/v1';
    try {
      const models=await listModels({provider:'local',address},1600);
      return {address,models};
    } catch {return null;}
  }));
  return results.filter(Boolean);
}

async function models() {
  const data = await request('http://127.0.0.1:11434/api/tags');
  return data.models.filter(item => item.details?.format === 'gguf' && !item.remote_host &&
    typeof item.name === 'string' && !/cloud/i.test(item.name)).map(item => item.name);
}

async function verifyModel(model) {
  if (!(await models()).includes(model)) throw Error('model');
  const info = await request('http://127.0.0.1:11434/api/show',{
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({model}),
  });
  if (info.remote_host || info.remote_model || info.details?.format !== 'gguf' ||
      (info.capabilities && !info.capabilities.includes('completion'))) throw Error('model');
}

function assistantProfiles(folder, safeStorage, connect) {
  const memory = new Map();
  const verified = new Map();
  function fingerprint({provider,address,model,key}) {
    return require('node:crypto').createHash('sha256').update(JSON.stringify([provider,address,model,key])).digest('hex');
  }
  async function testConnection(id,input) {
    file(id);
    verified.delete(id);
    const {base,headers}=compatibleOptions(input);
    const {model}=input;
    if (typeof model!=='string' || !model.trim() || model.length>256 ||
        (input.provider==='local' && /(?:-|:)cloud$/i.test(model))) throw Error('model');
    const result=await fetch(base+'/chat/completions',{
      method:'POST',headers:{...headers,'Content-Type':'application/json'},
      redirect:'error',signal:AbortSignal.timeout(120000),
      body:JSON.stringify({model,stream:false,max_tokens:16,messages:[{role:'user',content:'Respond with OK.'}]}),
    });
    if(!result.ok)throw Error('test');
    const message=(await result.json()).choices?.[0]?.message;
    if(typeof message?.content!=='string' || !message.content.trim())throw Error('test');
    verified.set(id,fingerprint(input));
    return true;
  }
  function file(id) {
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) throw Error('farm');
    return join(folder,id+'.json');
  }
  async function read(id) {
    const path = file(id);
    if (memory.has(id)) return memory.get(id);
    try { return JSON.parse(await fs.readFile(path,'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  }
  async function status(id) {
    const item = await read(id);
    if (!item) return null;
    const {provider,model,revision} = item;
    if(item.address) return {provider,model,revision,address:item.address,temporary:memory.has(id)};
    return {provider,model,revision,temporary:memory.has(id)};
  }
  async function update(id, input) {
    const path = file(id);
    if (input === null) {
      await fs.rm(path,{force:true});
      verified.delete(id);
      memory.delete(id);
      return null;
    }
    const {provider,key,model,consent} = input;
    if (consent !== true) throw Error('consent');
    const item = {provider,revision:randomUUID()};
    if (provider === 'codex') {
      if (!await connect()) throw Error('login');
    } else if (provider === 'ollama') {
      await verifyModel(model);
      item.model = model;
    } else if (provider==='local' || provider==='remote') {
      if(verified.get(id)!==fingerprint(input))throw Error('test');
      item.address=compatibleBase(provider,input.address);
      item.model=model;
    } else {
      if (!endpoints.has(provider) || typeof key !== 'string' || !/^[!-~]{12,512}$/.test(key)) throw Error('key');
      const headers = provider === 'anthropic' ? {'x-api-key':key,'anthropic-version':'2023-06-01'}
        : provider === 'gemini' ? {'x-goog-api-key':key} : {Authorization:'Bearer '+key};
      await request(endpoints.get(provider),{headers});
    }
    if (key && (item.address || endpoints.has(provider))) {
      if (!safeStorage.isEncryptionAvailable() || (process.platform === 'linux' &&
          ['basic_text','unknown'].includes(safeStorage.getSelectedStorageBackend()))) {
        await fs.rm(path,{force:true});
        memory.set(id,{...item,key});
        return status(id);
      }
      item.secret = (await safeStorage.encryptStringAsync(key)).toString('base64');
    }
    await fs.mkdir(folder,{recursive:true,mode:0o700});
    const tmp = path+'.'+item.revision;
    await fs.writeFile(tmp,JSON.stringify(item),{mode:0o600,flag:'wx'});
    await fs.rename(tmp,path);
    memory.delete(id);
    return status(id);
  }
  async function credentials(id,revision) {
    const item = await read(id);
    if (!item || !revision || item.revision !== revision) return null;
    if (item.provider === 'ollama') await verifyModel(item.model);
    const key = item.secret ? (await safeStorage.decryptStringAsync(Buffer.from(item.secret,'base64'))).result : item.key;
    if (item.address) return {provider:item.provider,key,model:item.model,consent:true,address:compatibleBase(item.provider,item.address)};
    return {provider:item.provider,key,model:item.model,consent:true};
  }
  return {status,update,credentials,models,listModels,discover,testConnection};
}
module.exports = {assistantProfiles};
