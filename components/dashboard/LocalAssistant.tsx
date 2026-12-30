'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, X } from 'lucide-react';
import { GandinoIcon } from '@/components/icons/GandinoIcon';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { ModalDialog } from '@/components/ui/ModalPortal';
import type { Locale } from '@/lib/i18n/config';

const providers = {
  codex: 'ChatGPT - Codex',
  local: 'IA local',
  ollama: 'Ollama',
  remote: 'API compatible con OpenAI',
  openai: 'OpenAI - API',
  anthropic: 'Claude - API',
  gemini: 'Gemini - API',
};
const servers = [
  ['LM Studio',1234], ['Jan',1337], ['llama.cpp / LocalAI',8080], ['vLLM',8000], ['Ollama',11434],
] as const;
type Detected = {address: string; models: string[]};
type Provider = keyof typeof providers;
export type Profile = {provider: Provider; model?: string; address?: string; temporary: boolean; revision: string};
type Props = {farmId: string; locale: Locale};
type Request = {address: string; provider: Provider; model: string; key: string; consent: boolean};

function bridge() {
  const desktop = (window as Window & {gandeoDesktop?: {
    assistant(action: 'status' | 'update', id: string, input?: Request | null): Promise<Profile | null>;
    assistant(action: 'discover', id: string): Promise<Detected[]>;
    assistant(action: 'list', id: string, input: Request): Promise<string[]>;
    assistant(action: 'test', id: string, input: Request): Promise<boolean>;
    assistant(action: 'models', id: string): Promise<string[]>;
  }}).gandeoDesktop;
  if (!desktop) throw Error('desktop');
  return desktop;
}

function useProfile(farmId: string) {
  const [profile, setProfile] = useState<Profile | null>();
  useEffect(() => {
    let current = true;
    const updated = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail.farmId === farmId) {
        current = false;
        setProfile(detail.profile);
      }
    };
    window.addEventListener('gandeo:assistant-profile', updated);
    void Promise.resolve().then(() => bridge().assistant('status', farmId)).catch(() => null)
      .then(result => { if (current) setProfile(result); });
    return () => {
      current = false;
      window.removeEventListener('gandeo:assistant-profile', updated);
    };
  }, [farmId]);
  return profile;
}

export function LocalAssistantGate({farmId, locale, openLabel, initiallyOpen, workspaceFallback, children}: Props & {
  openLabel: string; initiallyOpen?: boolean; workspaceFallback?: (state: 'loading' | 'unconfigured') => ReactNode; children: (profile: Profile) => ReactNode;
}) {
  const profile = useProfile(farmId);
  const [open, setOpen] = useState(false);
  const pending = useRef(Boolean(initiallyOpen));
  const router = useRouter();
  const gl = locale === 'gl';
  const href = '/'+locale+'/dashboard/settings/preferences?farm='+encodeURIComponent(farmId)+'#gandino';
  const notice = 'gandeo:gandino:intro:'+farmId;
  const show = useCallback(() => {
    if (profile === undefined) {pending.current = true; return;}
    if (profile) return;
    try {
      if (localStorage.getItem(notice)) {
        router.push(href);
        return;
      }
    } catch { /* The dialog still works without browser storage. */ }
    setOpen(true);
  }, [profile, href, notice, router]);
  function dismiss() {
    try { localStorage.setItem(notice, 'seen'); } catch { /* optional */ }
    setOpen(false);
  }
  useEffect(() => {
    if (profile === undefined) return;
    if (pending.current) {
      pending.current = false;
      if (!profile) queueMicrotask(show);
    }
    if (profile) return;
    window.addEventListener('gandeo:open-assistant', show);
    window.addEventListener('gandeo:toggle-assistant-state', show);
    return () => {
      window.removeEventListener('gandeo:open-assistant', show);
      window.removeEventListener('gandeo:toggle-assistant-state', show);
    };
  }, [profile, show]);
  if (profile) return children(profile);
  if (workspaceFallback) {
    return <>{workspaceFallback(profile === undefined ? 'loading' : 'unconfigured')}</>;
  }
  return <>
    <button type="button" aria-label={openLabel} aria-haspopup="dialog" data-dashboard-tour-target="gandino"
      onClick={show}
      className="fixed bottom-[var(--dashboard-assistant-bottom)] right-8 z-[70] hidden h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg md:flex">
      <GandinoIcon size={42} variant="on-primary" aria-hidden="true" />
    </button>
    {open && profile === null && <ModalDialog labelledBy="gandino-title" onClose={dismiss} panelClassName="max-w-sm p-6">
      <div className="flex items-start justify-between">
        <div className="rounded-full bg-primary/10 p-2 text-primary"><GandinoIcon size={38} aria-hidden="true" /></div>
        <button type="button" className="rounded-full p-2 hover:bg-muted" aria-label={gl?'Pechar':'Cerrar'} onClick={dismiss}><X size={20}/></button>
      </div>
      <h2 id="gandino-title" className="mt-4 text-xl font-bold">{gl?'O chat de Gandiño está desactivado':'El chat de Gandiño está desactivado'}</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{gl?'Conecta a túa conta de IA ou escolle un modelo que funcione neste equipo.':'Conecta tu cuenta de IA o elige un modelo que funcione en este equipo.'}</p>
      <button type="button" className="mt-5 min-h-11 w-full rounded-full bg-primary px-4 font-semibold text-primary-foreground"
        onClick={() => {dismiss();router.push(href);}}>{gl?'Ir a axustes':'Ir a ajustes'}</button>
    </ModalDialog>}
  </>;
}

const inputStyle = 'min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm';
const buttonStyle = 'min-h-11 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50';

export function LocalAssistantSettings({farmId, locale}: Props) {
  const gl = locale === 'gl';
  const profile = useProfile(farmId);
  const [provider, setProvider] = useState<Provider>('codex');
  const [key, setKey] = useState('');
  const [model, setModel] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [address,setAddress] = useState('');
  const [tested,setTested] = useState(false);
  const [detected,setDetected] = useState<Detected[]>([]);
  const compatible = provider === 'local' || provider === 'remote';
  const local = provider === 'ollama' || provider === 'local';
  const input = {provider,model:model.trim(),key,address:address.trim(),consent:local || consent};

  function changeServer(next: string, found: Detected[] = detected) {
    const list = found.find(server => server.address === next)?.models ?? [];
    setTested(false); setError(''); setConsent(false); setKey('');
    setAddress(next); setModels(list); setModel(list[0] ?? '');
  }

  async function discover() {
    setBusy(true);
    try {
      const found = await bridge().assistant('discover',farmId);
      setDetected(found);
      changeServer(found[0]?.address ?? '',found);
    } catch {setError(gl?'Non se puido buscar. Introduce o enderezo.':'No se pudo buscar. Introduce la dirección.');}
    finally {setBusy(false);}
  }
  async function check(test: boolean) {
    setError(''); setBusy(true); setTested(false);
    try {
      if (test) {
        setTested(await bridge().assistant('test',farmId,input));
      } else {
        const list = await bridge().assistant('list',farmId,input);
        setModels(list); setModel(list[0] ?? '');
        if (!list.length) throw Error('empty');
      }
    } catch {
      setError(test
        ? (gl?'O modelo non respondeu. Revisa o enderezo, o nome e a clave.':'El modelo no respondió. Revisa la dirección, el nombre y la clave.')
        : (gl?'Non se puideron listar os modelos. Escribe o nome exacto.':'No se pudieron listar los modelos. Escribe el nombre exacto.'));
    } finally {setBusy(false);}
  }
  const api = !local && provider !== 'codex';

  async function scan() {
    setBusy(true);
    setError('');
    try {
      const list = await bridge().assistant('models', farmId);
      setModels(list);
      setModel(list[0] ?? '');
      if (!list.length) throw Error('empty');
    } catch {
      setModel('');
      setModels([]);
      setError(gl?'Abre Ollama cun modelo local de chat instalado e volve buscar.':'Abre Ollama con un modelo local de chat instalado y vuelve a buscar.');
    } finally {setBusy(false);}
  }
  async function save() {
    setBusy(true);
    setError('');
    try {
      const next = await bridge().assistant('update',farmId,profile ? null : input);
      changeServer('',[]); setProvider('codex'); setDetected([]);
      window.dispatchEvent(new CustomEvent('gandeo:assistant-profile',{detail:{farmId,profile:next}}));
    } catch {
      setError(gl?'Non se puido completar a operación. Revisa a conexión e téntao de novo.':'No se pudo completar la operación. Revisa la conexión e inténtalo de nuevo.');
    } finally {setBusy(false);}
  }
  return <section id="gandino" aria-labelledby="gandino-settings" className="scroll-mt-24 rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
    <div className="flex items-center gap-3">
      <div className="rounded-full bg-primary/10 p-2 text-primary"><GandinoIcon size={32} aria-hidden="true" /></div>
      <div><h3 id="gandino-settings" className="font-bold">Gandiño</h3>
        <p role="status" className="flex items-center gap-1 text-sm text-muted-foreground">
          {profile ? <>
      {profile.address && <p className="mt-2 break-all text-xs text-muted-foreground">{profile.address}</p>}<CheckCircle2 size={16} className="text-primary"/> Conectado a {providers[profile.provider]} {profile.model}</> : profile === null ? 'Chat desactivado' : '…'}
        </p>
      </div>
    </div>
    {profile ? <>
      {profile.address && <p className="mt-2 break-all text-xs text-muted-foreground">{profile.address}</p>}
      {profile.temporary && <p className="mt-3 text-sm">{gl?'Este equipo non dispón de almacenamento seguro. A clave só durará ata pechar a aplicación.':'Este equipo no dispone de almacenamiento seguro. La clave solo durará hasta cerrar la aplicación.'}</p>}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className={buttonStyle} onClick={() => window.dispatchEvent(new Event('gandeo:open-assistant'))}>{gl?'Abrir o chat':'Abrir chat'}</button>
        <button type="button" className="min-h-11 px-3 text-sm font-semibold text-muted-foreground" disabled={busy} onClick={save}>Desconectar</button>
      </div>
    </> : profile === null && <fieldset className="mt-5 max-w-xl space-y-4" disabled={busy}>
      <label className="block space-y-2 text-sm font-semibold"><span>{gl?'Que IA queres usar nesta explotación?':'¿Qué IA quieres usar en esta explotación?'}</span>
        <SearchableSelect aria-label="IA de Gandiño" value={provider} className={inputStyle} onValueChange={id => {
          const value = id as Provider;
          setProvider(value); changeServer('',[]); setDetected([]);
          if (value === 'local') void discover();
          if (value === 'ollama') void scan();
        }}>
          {Object.entries(providers).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
        </SearchableSelect>
      </label>
      {compatible ? <>
        {local ? <>
          <p className="text-sm text-muted-foreground">{gl?'Escolle o servidor que executa o modelo neste equipo.':'Elige el servidor que ejecuta el modelo en este equipo.'}</p>
          <div className="flex flex-wrap gap-2">
            {servers.map(([label,port]) => {
              const url='http://127.0.0.1:'+port+'/v1';
              const found=detected.some(server=>server.address===url);
              return <button type="button" key={port} aria-pressed={address===url} onClick={()=>changeServer(url)}
                className="inline-flex min-h-10 items-center gap-1 rounded-full border border-border px-3 text-sm hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10">
                {found && <CheckCircle2 size={15} className="text-primary" aria-label="Detectado"/>}{label}
              </button>;
            })}
          </div>
          <p role="status" className="text-sm text-muted-foreground">
            {busy ? '…' : detected.length ? (gl?'Servidores detectados - ':'Servidores detectados - ')+detected.length : (gl?'Sen detección automática. Escolle un motor ou escribe o enderezo.':'No se detectó ningún servidor. Elige un motor o escribe la dirección.')}
          </p>
        </> : <p className="text-sm text-muted-foreground">{gl?'Usa a URL base HTTPS dun provedor de confianza.':'Usa la URL base HTTPS de un proveedor de confianza.'}</p>}
        <label className="block space-y-1 text-sm"><span>{gl?'Enderezo do servidor':'Dirección del servidor'}</span>
          <input type="url" className={inputStyle} value={address} placeholder={local?'http://127.0.0.1:1234/v1':'https://api.example.com/v1'} autoComplete="off" spellCheck={false} onChange={event=>changeServer(event.target.value)} />
        </label>
        <label className="block space-y-1 text-sm"><span>Clave API (opcional)</span>
          <input type="password" className={inputStyle} value={key} maxLength={512} autoComplete="off" onChange={event=>{setKey(event.target.value.trim());setTested(false);setError('');}}/>
        </label>
        {!local && <label className="flex gap-3 text-sm"><input type="checkbox" className="mt-1 size-4 shrink-0" checked={consent} onChange={event=>{setConsent(event.target.checked);setTested(false);}}/>
          {gl?'Autorizo conectar con este provedor e enviar o historial e o contexto desta explotación ao usar o chat. Pode ter custo.':'Autorizo conectar con este proveedor y enviar el historial y el contexto de esta explotación al usar el chat. Puede tener coste.'}
        </label>}
        <button type="button" className="text-sm font-semibold text-primary underline disabled:opacity-50" onClick={()=>check(false)} disabled={!input.address || !input.consent}>
          {gl?'Buscar modelos':'Buscar modelos'}
        </button>
        <label className="block space-y-1 text-sm"><span>Modelo</span>
          <SearchableSelect allowCustomValue aria-label="Modelo" value={model} placeholder={gl?'Escolle ou escribe o nome':'Elige o escribe el nombre'} className={inputStyle}
            onValueChange={value=>{setModel(value);setTested(false);setError('');}}>
            {models.map(item=><option key={item} value={item}>{item}</option>)}
          </SearchableSelect>
        </label>
        <p className="text-xs leading-5 text-muted-foreground">{gl?'A proba envía unha mensaxe breve sen datos da explotación.':'La prueba envía un mensaje breve sin datos de la explotación.'} {local && (gl?'Comproba que o teu servidor non reenvía consultas a internet.':'Comprueba que tu servidor no reenvía consultas a internet.')}</p>
        <button className="mr-3 min-h-11 rounded-full border border-border px-4 text-sm font-semibold disabled:opacity-50" type="button" disabled={!input.address || !input.model || !input.consent} onClick={()=>check(true)}>
          {tested ? '✓ Conexión verificada' : 'Probar conexión'}
        </button>
      </> : local ? <>
        <p className="text-sm text-muted-foreground">{gl?'Usa un modelo xa instalado neste equipo.':'Usa un modelo ya instalado en este equipo.'}</p>
        <div className="flex items-center gap-3">
          {models.length>0 && <SearchableSelect aria-label="Modelo" className={inputStyle} value={model} onValueChange={setModel}>{models.map(item=><option key={item} value={item}>{item}</option>)}</SearchableSelect>}
          <button type="button" className="shrink-0 text-sm font-semibold text-primary underline" onClick={scan}>{gl?'Buscar de novo':'Volver a buscar'}</button>
        </div>
      </> : <>
        {api && <label className="block space-y-2 text-sm"><span>Clave API</span>
          <input type="password" autoComplete="off" spellCheck={false} maxLength={512} value={key} className={inputStyle} onChange={event=>{setKey(event.target.value.trim());setConsent(false);}}/>
          <span className="block text-xs text-muted-foreground">{gl?'A API pode ter custo. Gardaremos a clave cifrada se o equipo o permite.':'La API puede tener coste. Guardaremos la clave cifrada si el equipo lo permite.'}</span>
        </label>}
        <label className="flex items-start gap-3 text-sm leading-6"><input className="mt-1 size-4 shrink-0 accent-primary" type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/>
          {gl?'Autorizo enviar o historial do chat e o contexto desta explotación a':'Autorizo enviar el historial del chat y el contexto de esta explotación a'} {provider==='anthropic'?'Anthropic':provider==='gemini'?'Google':'OpenAI'} {gl?'ata que desconecte o provedor.':'hasta que desconecte el proveedor.'}
        </label>
      </>}
      <button className={buttonStyle} type="button" onClick={save} disabled={busy || (compatible ? !tested : local ? !model : !consent || (api && !/^[!-~]{12,512}$/.test(key)))}>
        {busy?'…':compatible?(gl?'Gardar':'Guardar'):provider==='codex'?'Conectar ChatGPT':local?'Usar modelo':'Conectar'}
      </button>
    </fieldset>}
    {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
  </section>;
}
