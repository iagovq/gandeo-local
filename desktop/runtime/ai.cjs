const { execFile } = require('node:child_process');
const { existsSync, readdirSync, promises: fs } = require('node:fs');
const { homedir, tmpdir } = require('node:os');
const { join, delimiter } = require('node:path');

function findCodex(folder=process.env.GANDEO_CODEX_BIN) {
  const home = homedir();
  const windows = process.platform === 'win32';
  const exe = windows ? 'codex.exe' : 'codex';
  const versions = join(home, '.nvm','versions','node');
  const dirs = [join(home,'.local','bin'), join(home,'.cargo','bin')];
  if (windows) {
    if (process.env.APPDATA) dirs.push(join(process.env.APPDATA, 'npm'));
  } else {
    dirs.push('/opt/homebrew/bin','/usr/local/bin','/usr/bin','/Applications/Codex.app/Contents/Resources');
    if (existsSync(versions)) dirs.push(...readdirSync(versions).sort().reverse().map(v => join(versions,v,'bin')));
  }
  if(folder)dirs.push(folder);
  for (const dir of dirs) {
    if (existsSync(join(dir,exe))) return [join(dir,exe),dir];
    if (windows) {
      const platform = process.arch === 'arm64' ? 'aarch64' : 'x86_64';
      const vendor = join(dir,'node_modules','@openai','codex','node_modules','@openai','codex-win32-'+process.arch,
        'vendor',platform+'-pc-windows-msvc');
      for (const sub of ['bin','codex']) {
        const path = join(vendor,sub,exe);
        if (existsSync(path)) return [path,dir];
      }
    }
  }
  throw Error('codex');
}

async function codex(prompt) {
  const [file, dir] = findCodex();
  const cwd = await fs.mkdtemp(join(tmpdir(),'gandeo-'));
  const env = { HOME: homedir(), TMPDIR: cwd, PATH: [dir, '/usr/bin','/bin'].join(delimiter) };
  if (process.platform === 'win32') {
    for (const name of ['SystemRoot','LOCALAPPDATA','APPDATA','USERPROFILE','TEMP','TMP']) env[name] = process.env[name];
    env.PATH = [dir,join(process.env.SystemRoot,'System32')].join(delimiter);
  }
  function run(args, input = '') {
    return new Promise((resolve,reject) => {
      const child = execFile(file,args,{cwd,env,timeout:90000,windowsHide:true},(error,out,err) => {
        if (error) reject(Error('codex'));
        else resolve(input ? out : out+err);
      });
      child.stdin.on('error', () => reject(Error('codex')));
      child.stdin.end(input);
    });
  }
  try {
    if (!(await run(['login','status'])).includes('Logged in using ChatGPT')) throw Error('codex');
    return await run(['exec','--ephemeral','--ignore-user-config','--ignore-rules','--skip-git-repo-check',
      '--sandbox','read-only','--disable','shell_tool','--disable','unified_exec','-c','web_search="disabled"','-'],
      'Asesora en ganadería en español. Solo texto, sin herramientas ni archivos.\n'+prompt);
  } finally { await fs.rm(cwd, {recursive:true,force:true}); }
}

const providers = {
  openai: ['https://api.openai.com/v1/chat/completions','gpt-5.4-mini'],
  anthropic: ['https://api.anthropic.com/v1/messages','claude-haiku-4-5'],
  gemini: ['https://generativelanguage.googleapis.com/v1beta/openai/chat/completions','gemini-3.5-flash'],
};

async function ask({ provider, prompt, key }) {
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > (provider === 'codex' ? 200000 : 4000)) throw Error('invalid');
  if (provider === 'codex') return codex(prompt);
  if (!Object.hasOwn(providers,provider) || typeof key !== 'string' || !/^[!-~]{12,512}$/.test(key)) throw Error('invalid');
  const [url,model] = providers[provider];
  const headers = { 'Content-Type':'application/json' };
  if (provider === 'anthropic') Object.assign(headers,{'x-api-key':key,'anthropic-version':'2023-06-01'});
  else headers.Authorization = 'Bearer '+key;
  const body = {model,messages:[{role:'user',content:prompt}],...(provider === 'openai'
    ? {store:false,max_completion_tokens:4096} : {max_tokens:4096})};
  const response = await fetch(url,{headers,method:'POST',redirect:'error',signal:AbortSignal.timeout(60000),body:JSON.stringify(body)});
  if (!response.ok) throw Error('provider');
  const result = await response.json();
  if (provider === 'anthropic' && result.stop_reason === 'end_turn') return result.content[0].text;
  if (result.choices?.[0]?.finish_reason === 'stop') return result.choices[0].message.content;
  throw Error('provider');
}
module.exports = {ask,findCodex};
