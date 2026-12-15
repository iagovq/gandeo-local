import 'server-only';

const models = {
  openai: ['https://api.openai.com/v1/chat/completions', 'gpt-5.4-mini'],
  anthropic: ['https://api.anthropic.com/v1/messages', 'claude-haiku-4-5'],
  gemini: ['https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', 'gemini-3.5-flash'],
} as const;

export async function desktopProfile(farm: string, revision: unknown) {
  if (!process.env.GANDEO_DESKTOP_TOKEN || process.env.GANDEO_LOCAL !== '1' ||
      typeof revision !== 'string' || !/^[a-f0-9-]{36}$/i.test(revision)) return null;
  const response = await fetch('http://127.0.0.1:3268/internal/assistant?' + new URLSearchParams({farm,revision}), {
    method: 'POST', headers: {authorization: 'Bearer '+process.env.SUPABASE_SERVICE_ROLE_KEY},
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(22000),
  }).catch(() => null);
  if (!response?.ok) return null;
  const value = await response.json();
  if (value?.provider === 'ollama' && typeof value.model === 'string') {
    return {provider:'ollama',model:value.model as string,key:''} as const;
  }
  if ((value?.provider === 'local' || value?.provider === 'remote') && value.consent === true &&
      typeof value.model === 'string' && typeof value.address === 'string') {
    return {provider:value.provider as 'local'|'remote', model:value.model as string,
      address:value.address as string,key:typeof value.key === 'string' ? value.key as string : ''};
  }
  return parsePersonalChat(value);
}

export function parsePersonalChat(value: unknown) {
  if (value === undefined) return null;
  if (!value || typeof value !== 'object') return false;
  const { provider, key, consent } = value as Record<string, unknown>;
  if (provider === 'codex' && consent === true && process.env.GANDEO_LOCAL === '1' &&
      ['http://127.0.0.1:3168','http://127.0.0.1:3268'].includes(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')) return {provider,key:''} as const;
  if (provider !== 'openai' && provider !== 'anthropic' && provider !== 'gemini') return false;
  if (consent !== true || typeof key !== 'string' || !/^[!-~]{12,512}$/.test(key)) return false;
  return { provider, key } as const;
}

export async function personalChat(
  connection: Exclude<Awaited<ReturnType<typeof desktopProfile>>, false | null>,
  system: string,
  messages: {role: string; content: string}[],
  requestSignal: AbortSignal,
): Promise<string | null> {
  const { provider, key } = connection;
  if (connection.provider === 'ollama') {
    try {
      const response = await fetch('http://127.0.0.1:11434/api/chat', {
        method:'POST', headers:{'Content-Type':'application/json'}, redirect:'error', cache:'no-store',
        signal:AbortSignal.any([requestSignal,AbortSignal.timeout(120000)]),
        body: JSON.stringify({model:connection.model,stream:false, messages:[{role:'system',content:system},...messages]}),
      });
      if (!response.ok) return null;
      const result = await response.json();
      const text = result.message?.content;
      return result.done === true && result.done_reason !== 'length' && typeof text === 'string' && text.trim() ? text : null;
    } catch { return null; }
  }
  if (provider === 'codex') {
    try {
      const {ask} = await import('../../desktop/runtime/ai.cjs');
      const prompt = JSON.stringify({system,messages});
      const answer = await ask({provider, prompt, key});
      return typeof answer === 'string' && answer.trim() ? answer : null;
    } catch { return null; }
  }
  if ('address' in connection) {
    try {
      const headers = new Headers({'Content-Type':'application/json'});
      if (key) headers.set('Authorization','Bearer '+key);
      const response = await fetch(connection.address+'/chat/completions', {
        method:'POST',headers,redirect:'error',cache:'no-store',
        signal:AbortSignal.any([requestSignal,AbortSignal.timeout(120000)]),
        body: JSON.stringify({model:connection.model,stream:false,messages:[{role:'system',content:system},...messages]}),
      });
      if (!response.ok) return null;
      const choice = (await response.json()).choices?.[0];
      const text = choice?.message?.content;
      return choice?.finish_reason === 'stop' && typeof text === 'string' && text.trim() ? text : null;
    } catch { return null; }
  }
  const [url, model] = models[connection.provider];
  const claude = provider === 'anthropic';
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (claude) {
    headers.set('x-api-key', key);
    headers.set('anthropic-version', '2023-06-01');
  } else {
    headers.set('Authorization', 'Bearer ' + key);
  }
  try {
    const response = await fetch(url, {
      method: 'POST', headers, redirect: 'error', cache: 'no-store',
      signal: AbortSignal.any([requestSignal, AbortSignal.timeout(45000)]),
      body: JSON.stringify({
        model, ...(provider === 'openai' ? { max_completion_tokens: 4096 } : { max_tokens: 4096 }),
        ...(claude ? { system, messages } : { messages: [{ role: 'system', content: system }, ...messages] }),
        ...(provider === 'openai' ? { store: false } : {}),
      }),
    });
    if (!response.ok) return null;
    const result = await response.json();
    if (claude ? result.stop_reason !== 'end_turn' : result.choices?.[0]?.finish_reason !== 'stop') return null;
    const text = claude ? result.content?.[0]?.text : result.choices[0].message?.content;
    return typeof text === 'string' && text.trim() ? text : null;
  } catch {
    // Never log upstream errors, which may contain credentials or farm data.
    return null;
  }
}
