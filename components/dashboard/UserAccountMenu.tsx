"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type MouseEvent as ReactMouseEvent } from "react";

import { signOut } from "@/app/login/actions";
import { SyncStatusIndicator } from "@/components/offline/SyncStatusIndicator";
import { useOfflineSync } from "@/components/offline/OfflineSyncProvider";
import { useOfflineSnapshot } from "@/components/offline/OfflineSnapshotProvider";
import { getSnapshotAge, isUsableOfflineSnapshot } from "@/lib/offline/offline-snapshot";
import { formatStorageBytes } from "@/lib/offline/offline-storage";
import type { Locale } from "@/lib/i18n/config";
import { localizePath } from "@/lib/i18n/navigation";
import type { Messages } from "@/lib/i18n/request";
import { Monitor, Pencil, Settings } from "lucide-react";

type UserAccountMenuProps = {
  locale: Locale;
  email: string;
  path?: string;
  pathByLocale?: Partial<Record<Locale, string>>;
  farmId?: string;
  viewEditorHref?: string;
  previewBase?: string;
  labels: {
    account: Messages["dashboard"]["account"];
    language: Messages["language"];
    theme: Messages["theme"];
    offlineStorage?: Messages["offlineStorage"];
    signOut: string;
    viewEditor?: Pick<Messages["dashboard"]["viewEditor"], "edit">;
  };
};


export function UserAccountMenu({
  locale,
  email,
  farmId,
  viewEditorHref,
  previewBase,
  labels,
}: UserAccountMenuProps) {
  const sync = useOfflineSync();
  const offlineSnapshot = useOfflineSnapshot();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const signOutReady = useRef(false);
  const desktop = process.env.NEXT_PUBLIC_GANDEO_DESKTOP === '1' && !previewBase;
  const userInitial = email.slice(0, 1).toUpperCase() || "G";
  const farmQuery = farmId ? `?farm=${encodeURIComponent(farmId)}` : "";
  const settingsHref = previewBase
    ? `${previewBase}?${new URLSearchParams({ view: 'settings', ...(farmId ? { farm: farmId } : {}) }).toString()}`
    : `${localizePath(locale, "/dashboard/settings")}${farmQuery}`;
  const farmSnapshot = farmId && isUsableOfflineSnapshot(offlineSnapshot.snapshot, farmId)
    ? offlineSnapshot.snapshot
    : null;
  const farmSnapshotAge = farmSnapshot ? getSnapshotAge(farmSnapshot) : null;
  const conflictCount = sync.pendingMutations.filter((mutation) => mutation.status === "failed").length;
  const offlineStorage = labels.offlineStorage ?? {
    size: locale === "gl" ? "Copia local: {size}" : "Copia local: {size}",
    quota: locale === "gl" ? "Espazo do navegador: {used} usados de {quota}" : "Espacio del navegador: {used} usados de {quota}",
    quotaUnavailable: locale === "gl" ? "O navegador non puido estimar o espazo dispoñible." : "El navegador no ha podido estimar el espacio disponible.",
    policy: locale === "gl" ? "Gárdanse datos estruturados e metadatos; os orixinais non se descargan automaticamente." : "Se guardan datos estructurados y metadatos; los originales no se descargan automáticamente.",
  };
  const snapshotSize = formatStorageBytes(offlineSnapshot.storage.snapshotBytes, locale);
  const storageQuota = offlineSnapshot.storage.usedBytes !== null && offlineSnapshot.storage.quotaBytes !== null
    ? offlineStorage.quota
      .replace("{used}", formatStorageBytes(offlineSnapshot.storage.usedBytes, locale))
      .replace("{quota}", formatStorageBytes(offlineSnapshot.storage.quotaBytes, locale))
    : offlineStorage.quotaUnavailable;

  function openViewEditorInstantly(event: ReactMouseEvent<HTMLAnchorElement>) {
    const isModifiedClick = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    const hasMountedEditor = typeof document !== "undefined"
      && document.querySelector("[data-dashboard-view-editor]");

    if (isModifiedClick || !hasMountedEditor) {
      setIsOpen(false);
      return;
    }

    event.preventDefault();
    setIsOpen(false);

    if (typeof window === "undefined" || !viewEditorHref) return;

    const targetUrl = new URL(viewEditorHref, window.location.origin);
    targetUrl.searchParams.set("editView", "1");
    window.history.replaceState(window.history.state, "", `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`);
    window.dispatchEvent(new CustomEvent("gandeo:dashboard-edit-view"));
  }

  function handleSignOut(event: FormEvent<HTMLFormElement>) {
    if (signOutReady.current) return;

    if (sync.pendingCount > 0) {
      const shouldContinue = window.confirm(
        locale === "gl"
          ? "Hai cambios pendentes. Continuar pechando sesión? Os cambios conservaranse no dispositivo para sincronizalos despois."
          : "Hay cambios pendientes. ¿Quieres cerrar sesión? Los cambios se conservarán en el dispositivo para sincronizarlos después.",
      );
      if (!shouldContinue) {
        event.preventDefault();
        return;
      }
    }

    if (!farmId) return;
    event.preventDefault();
    signOutReady.current = true;
    const form = event.currentTarget;
    void offlineSnapshot.clearFarmSnapshot(farmId)
      .catch(() => undefined)
      .then(() => form.requestSubmit());
  }

  useEffect(() => {
    function closeOnOutsideClick(event: MouseEvent | TouchEvent) {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("touchstart", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("touchstart", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={desktop ? "Gandeo Local" : labels.account.open}
        onClick={() => setIsOpen((current) => !current)}
        className="inline-flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-3 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
      >
        <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
          {desktop ? <Monitor aria-hidden="true" size={18} /> : <span aria-hidden="true">{userInitial}</span>}
          {!desktop && <SyncStatusIndicator status={sync.status} locale={locale} />}
        </span>
        <span className="hidden max-w-44 truncate sm:block">{desktop ? 'Gandeo Local' : email}</span>
        <ChevronIcon />
      </button>

      {isOpen ? (
        <div
          role="menu"
          className="fixed inset-x-3 top-16 z-50 overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-primary/10 dark:shadow-none sm:absolute sm:inset-auto sm:right-0 sm:top-auto sm:mt-3 sm:w-[min(22rem,calc(100vw-2rem))]"
        >
          <div className="border-b border-border px-4 py-4">
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              {desktop ? 'Gandeo Local' : labels.account.title}
            </p>
            <p className="mt-1 truncate text-sm font-semibold text-foreground">
              {desktop ? (locale === 'gl' ? 'Datos gardados neste equipo' : 'Datos guardados en este equipo') : email}
            </p>
          </div>

          <div className="space-y-2 px-4 py-4">
            {!desktop && !previewBase && (sync.status !== "idle" || sync.pendingCount > 0) ? (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-border bg-muted/60 px-3 py-3 text-sm"
              >
                <p className="font-semibold text-foreground">
                  {sync.status === "offline"
                    ? locale === "gl"
                      ? "Sen conexión"
                      : "Sin conexión"
                    : sync.status === "pending"
                      ? locale === "gl"
                        ? "Hai cambios pendentes"
                        : "Hay cambios pendientes"
                    : sync.status === "syncing"
                      ? locale === "gl"
                        ? "Sincronizando cambios…"
                        : "Sincronizando cambios…"
                      : sync.status === "synced"
                        ? locale === "gl"
                          ? "Cambios sincronizados"
                          : "Cambios sincronizados"
                        : locale === "gl"
                          ? "Hai cambios pendentes"
                          : "Hay cambios pendientes"}
                </p>
                {sync.pendingCount > 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {locale === "gl" ? "Pendentes" : "Pendientes"}: {sync.pendingCount}
                  </p>
                ) : null}
                {sync.status === "error" ? (
                  <button
                    type="button"
                    onClick={() => void sync.retrySync()}
                    className="mt-2 text-xs font-semibold text-primary underline-offset-2 hover:underline"
                  >
                    {locale === "gl" ? "Tentar de novo" : "Reintentar"}
                  </button>
                ) : null}
              </div>
            ) : null}
            {!desktop && !previewBase && sync.pendingMutations.some(item => item.status === 'failed') ? (
              <div className="space-y-2 rounded-xl border border-warning/30 p-3 text-sm">
                <p>{locale === 'gl' ? 'Cambios rexeitados: revísaos antes de volver rexistralos.' : 'Cambios rechazados: revísalos antes de volver a registrarlos.'}</p>
                {sync.pendingMutations.filter(item => item.status === 'failed').map(item => <div key={item.clientMutationId} className="flex items-center justify-between gap-2">
                  <span>{new Date(item.createdAt).toLocaleString(locale === 'gl' ? 'gl-ES' : 'es-ES')}</span>
                  <button type="button" className="text-xs font-semibold text-danger underline" onClick={() => void sync.discardFailedMutation(item.clientMutationId)}>{locale === 'gl' ? 'Descartar do dispositivo' : 'Descartar del dispositivo'}</button>
                </div>)}
              </div>
            ) : null}
            {!desktop && !previewBase && farmId ? (
              <div role="status" aria-live="polite" className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-3 text-sm">
                <p className="font-semibold text-foreground">
                  {offlineSnapshot.status === "ready"
                    ? locale === "gl" ? "Datos offline preparados" : "Datos offline preparados"
                    : offlineSnapshot.status === "stale"
                      ? locale === "gl" ? "A copia offline é antiga" : "La copia offline es antigua"
                      : offlineSnapshot.status === "loading"
                        ? locale === "gl" ? "Preparando datos offline…" : "Preparando datos offline…"
                        : locale === "gl" ? "Non hai copia offline preparada" : "No hay copia offline preparada"}
                </p>
                {farmSnapshot ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {locale === "gl" ? "Actualizada" : "Actualizada"}: {farmSnapshotAge === null ? "—" : new Date(farmSnapshot.capturedAt).toLocaleString(locale)}
                  </p>
                ) : null}
                {farmSnapshot ? (
                  <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                    <p>{offlineStorage.size.replace("{size}", snapshotSize)}</p>
                    <p>{storageQuota}</p>
                    <p>{offlineStorage.policy}</p>
                  </div>
                ) : null}
                <button
                  type="button"
                  disabled={!sync.isOnline || offlineSnapshot.isPreparing}
                  onClick={() => void offlineSnapshot.refreshSnapshot(farmId, locale).catch(() => undefined)}
                  className="mt-2 text-xs font-semibold text-primary underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {locale === "gl" ? "Actualizar datos offline" : "Actualizar datos offline"}
                </button>
                {conflictCount > 0 ? (
                  <p className="mt-2 text-xs font-semibold text-danger">
                    {locale === "gl" ? `Conflitos por revisar: ${conflictCount}` : `Conflictos por revisar: ${conflictCount}`}
                  </p>
                ) : null}
              </div>
            ) : null}
            <Link
              href={settingsHref}
              role="menuitem"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-between rounded-xl border border-border px-3 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-primary" />
                {locale === "gl" ? "Configuración" : "Configuración"}
              </div>
              <span className="text-muted-foreground">→</span>
            </Link>
            {!previewBase && viewEditorHref && labels.viewEditor ? (
              <Link
                href={viewEditorHref}
                role="menuitem"
                onClick={openViewEditorInstantly}
                className="flex items-center justify-between rounded-xl border border-border px-3 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
              >
                <div className="flex items-center gap-2">
                  <Pencil className="h-4 w-4 text-primary" />
                  {labels.viewEditor.edit}
                </div>
                <span className="text-muted-foreground">→</span>
              </Link>
            ) : null}
          </div>

          {desktop ? (
            <div className="border-t border-border p-2">
              <button type="button" role="menuitem"
                className="w-full rounded-xl px-3 py-3 text-left text-sm font-semibold text-primary hover:bg-muted"
                onClick={() => {
                  setIsOpen(false);
                  void (window as Window & { gandeoDesktop?: { cloud: () => Promise<void> } }).gandeoDesktop?.cloud();
                }}>
                Iniciar sesión en Gandeo Cloud
              </button>
            </div>
          ) : previewBase ? (
            <div className="border-t border-border px-4 py-3 text-xs leading-5 text-muted-foreground">
              {locale === "gl" ? "Demo con datos inventados · só lectura" : "Demo con datos inventados · solo lectura"}
            </div>
          ) : (
            <form action={signOut} onSubmit={handleSignOut} className="border-t border-border p-2">
              <input type="hidden" name="locale" value={locale} />
              <button
                role="menuitem"
                className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm font-semibold text-danger transition-colors hover:bg-danger-muted focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {labels.signOut}
                <SignOutIcon />
              </button>
            </form>
          )}
        </div>
      ) : null}
    </div>
  );
}

function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4 text-muted-foreground"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function SignOutIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}
