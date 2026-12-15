'use client';

import { useState } from 'react';
import { Terminal, Key, Trash2, Check, Copy, AlertCircle, Eye, Pencil, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';
import { createMcpApiKey, revokeMcpApiKey } from '@/app/dashboard/mcp-actions';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { MCP_DESKTOP, MCP_ENDPOINT } from '@/lib/mcp/mcp-agent-docs';
import { buildMcpAgentPrompt, buildMcpClientConfig } from '@/lib/mcp/mcp-agent-prompt';

type AccessLevel = 'read' | 'write' | 'admin';

type ApiKey = {
  id: string;
  name: string;
  farm_id: string;
  farm_name: string;
  access_level?: AccessLevel;
  created_at: string;
  last_used_at: string | null;
};

type McpFarmOption = {
  id: string;
  name: string;
  canCreateReadMcpKey: boolean;
  canCreateWriteMcpKey: boolean;
};

export function DeveloperSettingsPanel({
  locale,
  farmId,
  farms,
  apiKeys,
  canUseMcp,
  labels,
}: {
  locale: Locale;
  farmId: string;
  farms: McpFarmOption[];
  apiKeys: ApiKey[];
  canUseMcp: boolean;
  labels: Messages['dashboard']['settings']['developerPanel'];
}) {
  const router = useRouter();
  const [isCreating, setIsCreating] = useState(false);
  const [selectedFarmId, setSelectedFarmId] = useState(farmId);
  const [name, setName] = useState('');
  const [accessLevel, setAccessLevel] = useState<AccessLevel>('read');
  const [newCredential, setNewCredential] = useState<{ token: string; accessLevel: AccessLevel } | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const [copiedArtifact, setCopiedArtifact] = useState<'token' | 'prompt' | 'json' | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyPendingRevoke, setKeyPendingRevoke] = useState<string | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    
    setIsSubmitting(true);
    setCopyFailed(false);
    setError(null);
    try {
      const selectedFarm = farms.find((farm) => farm.id === selectedFarmId);
      if (!selectedFarm || !selectedFarm.canCreateReadMcpKey) return;
      const token = await createMcpApiKey(selectedFarmId, name.trim(), accessLevel);
      setNewCredential({ token, accessLevel });
      setName('');
      setAccessLevel('read');
      setIsCreating(false);
    } catch {
      setError(labels.createError);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRevoke() {
    if (!keyPendingRevoke || isRevoking) return;

    setIsRevoking(true);
    setRevokeError(null);
    try {
      await revokeMcpApiKey(keyPendingRevoke);
      setKeyPendingRevoke(null);
      router.refresh();
    } catch {
      setRevokeError(labels.revokeError);
    } finally {
      setIsRevoking(false);
    }
  }

  const copyToClipboard = async (value: string, artifact: 'token' | 'prompt' | 'json') => {
    try {
      setCopyFailed(false);
      await navigator.clipboard.writeText(value);
      setCopiedArtifact(artifact);
      setTimeout(() => setCopiedArtifact(null), 2000);
    } catch {
      setCopyFailed(true);
      setCopiedArtifact(null);
    }
  };

  const createdFarm = farms.find((farm) => farm.id === selectedFarmId) ?? farms[0];
  const canCreateSelectedMcpKey = createdFarm?.canCreateReadMcpKey ?? false;
  const canCreateSelectedWriteMcpKey = createdFarm?.canCreateWriteMcpKey ?? false;
  const prompt = newCredential && createdFarm
    ? buildMcpAgentPrompt({
        farmId: createdFarm.id,
        farmName: createdFarm.name,
        token: newCredential.token,
        accessLevel: newCredential.accessLevel,
        locale,
      })
    : null;
  const clientConfig = newCredential ? buildMcpClientConfig(newCredential.token) : null;

  const accessOptions = [
    {
      value: 'read' as const,
      label: labels.accessRead,
      help: labels.accessReadHelp,
      icon: Eye,
    },
    {
      value: 'write' as const,
      label: labels.accessWrite,
      help: labels.accessWriteHelp,
      icon: Pencil,
    },
    {
      value: 'admin' as const,
      label: labels.accessAdmin,
      help: labels.accessAdminHelp,
      icon: ShieldCheck,
    },
  ].filter((option) => option.value === 'read' || canCreateSelectedWriteMcpKey);

  const accessLabels: Record<AccessLevel, string> = {
    read: labels.accessRead,
    write: labels.accessWrite,
    admin: labels.accessAdmin,
  };

  if (!canUseMcp) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-center">
        <Terminal className="mx-auto h-12 w-12 text-muted-foreground/50 mb-4" />
        <h3 className="text-lg font-medium text-foreground mb-2">Model Context Protocol (MCP)</h3>
        <p className="text-muted-foreground mb-6 max-w-md mx-auto">
          {labels.upgradeNeeded}
        </p>
        <button
          onClick={() => router.push(`/${locale}/dashboard/settings/billing?farm=${farmId}`)}
          className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          {labels.upgradeButton}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {newCredential && prompt && clientConfig && (
        <div className="rounded-xl border border-green-500/20 bg-green-500/10 p-6">
          <div className="flex items-start gap-4">
            <AlertCircle className="h-5 w-5 text-green-600 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-semibold text-green-700 dark:text-green-400">
                {labels.tokenCreated}
              </h4>
              <p className="mt-1 text-sm text-green-600 dark:text-green-500 mb-4">
                {labels.tokenWarning}
              </p>
              {copyFailed && (
                <p role="alert" className="mb-3 text-sm text-danger">
                  {locale === 'gl' ? 'Non se puido copiar. Selecciona o texto e cópiao manualmente.' : 'No se pudo copiar. Selecciona el texto y cópialo manualmente.'}
                </p>
              )}
              <div className="flex min-w-0 items-center gap-2">
                <code className="min-w-0 flex-1 bg-background/50 px-3 py-2 rounded-lg font-mono text-sm border border-green-500/20 truncate">
                  {newCredential.token}
                </code>
                <button
                  onClick={() => void copyToClipboard(newCredential.token, 'token')}
                  className="flex shrink-0 items-center gap-2 rounded-lg bg-green-500/20 px-3 py-2 text-sm font-medium text-green-700 hover:bg-green-500/30 transition-colors"
                >
                  {copiedArtifact === 'token' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copiedArtifact === 'token' ? labels.copied : labels.copy}
                </button>
              </div>
              {newCredential.accessLevel === 'read' && (
                <details className="mt-4 rounded-xl border border-border bg-background p-4 text-sm">
                  <summary className="cursor-pointer font-semibold">Codex · {locale === 'gl' ? 'Só lectura' : 'Solo lectura'}</summary>
                  <p className="my-3">{MCP_DESKTOP ? (locale === 'gl' ? 'Garda a clave en GANDEO_LOCAL_MCP_TOKEN no equipo onde se executa Codex. Non a pegues no chat.' : 'Guarda la clave en GANDEO_LOCAL_MCP_TOKEN en el equipo donde se ejecuta Codex. No la pegues en el chat.') : locale === 'gl'
                    ? 'Inicia sesión con ChatGPT en Codex CLI. Garda a clave de Gandeo na variable de contorno GANDEO_MCP_TOKEN e executa este comando no terminal. Non pegues a clave no chat.'
                    : 'Inicia sesión con ChatGPT en Codex CLI. Guarda la clave de Gandeo en la variable de entorno GANDEO_MCP_TOKEN y ejecuta este comando en la terminal. No pegues la clave en el chat.'}</p>
                  <code className="block select-all break-words">codex mcp add {MCP_DESKTOP ? 'gandeo-local' : 'gandeo'} --url {MCP_ENDPOINT} --bearer-token-env-var {MCP_DESKTOP ? 'GANDEO_LOCAL_MCP_TOKEN' : 'GANDEO_MCP_TOKEN'}</code>
                  <p className="mt-2">{locale === 'gl' ? 'Abre Codex desde ese terminal e pide' : 'Abre Codex desde esa terminal y pide'} «Gandeo · describe_access».</p>
                </details>
              )}
              <div className="mt-6 rounded-xl border border-primary/20 bg-background/70 p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h4 className="font-semibold text-foreground">{labels.promptTitle}</h4>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">{MCP_DESKTOP ? (locale === 'gl' ? 'Configura primeiro o cliente MCP neste equipo.' : 'Configura primero el cliente MCP en este equipo.') : labels.promptDescription}</p>
                  </div>
                  <button
                    onClick={() => void copyToClipboard(prompt, 'prompt')}
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                  >
                    {copiedArtifact === 'prompt' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copiedArtifact === 'prompt' ? labels.promptCopied : labels.promptCopy}
                  </button>
                </div>
                <textarea
                  readOnly
                  value={prompt}
                  aria-label={labels.promptTitle}
                  rows={14}
                  className="mt-4 w-full resize-y rounded-xl border border-border bg-card p-4 font-mono text-xs leading-6 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <p className="mt-3 text-xs leading-5 text-muted-foreground">{MCP_DESKTOP ? (locale === 'gl' ? 'O prompt non inclúe a clave. A configuración JSON si. Gárdaa en privado.' : 'El prompt no incluye la clave. La configuración JSON sí. Guárdala en privado.') : labels.promptWarning}</p>
                <details className="mt-4 rounded-xl border border-border bg-card p-4">
                  <summary className="cursor-pointer text-sm font-semibold text-foreground">{labels.jsonTitle}</summary>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">{labels.jsonDescription}</p>
                  <textarea
                    readOnly
                    value={clientConfig}
                    aria-label={labels.jsonTitle}
                    rows={10}
                    className="mt-3 w-full resize-y rounded-xl border border-border bg-background p-4 font-mono text-xs leading-6 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <button
                    onClick={() => void copyToClipboard(clientConfig, 'json')}
                    className="mt-3 inline-flex h-9 items-center justify-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
                  >
                    {copiedArtifact === 'json' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copiedArtifact === 'json' ? labels.jsonCopied : labels.jsonCopy}
                  </button>
                </details>
              </div>
              <button 
                onClick={() => setNewCredential(null)}
                className="mt-4 text-sm font-medium text-green-700 hover:underline"
              >
                {labels.close}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <Key className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-foreground">{labels.keysTitle}</h3>
          </div>
          {!isCreating && canCreateSelectedMcpKey && (
            <button
              onClick={() => setIsCreating(true)}
              className="inline-flex h-9 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {labels.create}
            </button>
          )}
        </div>

        {isCreating && (
          <form onSubmit={handleCreate} className="p-6 border-b border-border bg-muted/30">
            <div className="space-y-5 max-w-2xl">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1" htmlFor="mcp-farm-select">
                  {labels.farmLabel}
                </label>
                <SearchableSelect
                  id="mcp-farm-select"
                  value={selectedFarmId}
                  onValueChange={(nextFarmId) => {
                    const nextFarm = farms.find((farm) => farm.id === nextFarmId);
                    setSelectedFarmId(nextFarmId);
                    if (!nextFarm?.canCreateWriteMcpKey) setAccessLevel('read');
                  }}
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {farms.map((farm) => (
                    <option key={farm.id} value={farm.id}>{farm.name}</option>
                  ))}
                </SearchableSelect>
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{labels.farmHelp}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  {labels.nameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={labels.namePlaceholder}
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
              <div>
                <p className="mb-2 text-sm font-medium text-foreground">{labels.accessLabel}</p>
                <div className="grid gap-3 md:grid-cols-3">
                  {accessOptions.map((option) => {
                    const Icon = option.icon;
                    const selected = accessLevel === option.value;
                    return (
                      <label
                        key={option.value}
                        className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                          selected
                            ? 'border-primary bg-primary/5 text-foreground'
                            : 'border-border bg-background hover:border-primary/40'
                        }`}
                      >
                        <input
                          type="radio"
                          name="accessLevel"
                          value={option.value}
                          checked={selected}
                          onChange={() => setAccessLevel(option.value)}
                          className="sr-only"
                        />
                        <span className="flex items-center gap-2 text-sm font-semibold">
                          <Icon className="h-4 w-4 text-primary" />
                          {option.label}
                        </span>
                        <span className="mt-2 block text-xs leading-relaxed text-muted-foreground">
                          {option.help}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="h-9 px-4 text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                  {labels.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-9 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {isSubmitting ? '…' : labels.save}
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="divide-y divide-border">
          {apiKeys.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              {labels.empty}
            </div>
          ) : (
            apiKeys.map((key) => (
              <div key={key.id} className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h4 className="break-words font-medium text-foreground">{key.name}</h4>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                      {accessLabels[key.access_level ?? 'read']}
                    </span>
                    <span>{labels.farmLabel}: {key.farm_name}</span>
                    <span>{labels.createdOn}: {new Date(key.created_at).toLocaleDateString(locale)}</span>
                    <span>•</span>
                    <span>{labels.lastUsed}: {key.last_used_at ? new Date(key.last_used_at).toLocaleDateString(locale) : labels.neverUsed}</span>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setRevokeError(null);
                    setKeyPendingRevoke(key.id);
                  }}
                  className="flex h-9 w-full items-center justify-center rounded-lg border border-border bg-card px-3 text-sm font-medium text-destructive transition-colors hover:bg-destructive hover:text-destructive-foreground sm:w-auto"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  {labels.revoke}
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {keyPendingRevoke ? (
        <ModalDialog
          labelledBy="mcp-revoke-title"
          onClose={() => {
            if (!isRevoking) setKeyPendingRevoke(null);
          }}
          panelClassName="max-w-md p-6"
        >
          <h3 id="mcp-revoke-title" className="text-lg font-bold text-foreground">{labels.revokeConfirm}</h3>
          {revokeError ? <p role="alert" className="mt-3 text-sm text-destructive">{revokeError}</p> : null}
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" disabled={isRevoking} onClick={() => setKeyPendingRevoke(null)} className="h-10 rounded-full border border-border px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50">
              {labels.cancel}
            </button>
            <button
              type="button"
              data-action-feedback="off"
              aria-busy={isRevoking || undefined}
              disabled={isRevoking}
              onClick={() => void handleRevoke()}
              className="inline-flex h-10 min-w-[7rem] items-center justify-center gap-2 rounded-full bg-destructive px-4 text-sm font-semibold text-destructive-foreground transition-all hover:bg-destructive/90 active:scale-[0.98] disabled:cursor-wait disabled:opacity-70"
            >
              {isRevoking ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" aria-hidden="true" />
                  {labels.revokePending}
                </>
              ) : labels.revoke}
            </button>
          </div>
        </ModalDialog>
      ) : null}
    </div>
  );
}
