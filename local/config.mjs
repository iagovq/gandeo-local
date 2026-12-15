import {randomBytes,createHmac} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';

export const folder = join(homedir(),'.gandeo-personal');
export const configPath = join(folder,'config.json');
export const email = 'local@gandeo.invalid';
export const origin = 'http://127.0.0.1:3167';
export const api = 'http://127.0.0.1:3168';

export function config() {
  if (existsSync(configPath)) return JSON.parse(readFileSync(configPath,'utf8'));
  mkdirSync(folder,{recursive:true,mode:0o700});
  const JWT_SECRET = randomBytes(48).toString('hex');
  function token(role) {
    const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
    const header = encode({alg:'HS256',typ:'JWT'});
    const body = encode({role,iss:'supabase',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+315360000});
    const message = header+'.'+body;
    return message+'.'+createHmac('sha256',JWT_SECRET).update(message).digest('base64url');
  }
  const settings = {DB_PASS:randomBytes(32).toString('hex'),JWT_SECRET,ANON_KEY:token('anon'),SERVICE_KEY:token('service_role'),password:randomBytes(18).toString('base64url')};
  writeFileSync(configPath,JSON.stringify(settings,null,2),{flag:'wx',mode:0o600});
  return settings;
}
