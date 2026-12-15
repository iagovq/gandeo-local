'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { useOfflineSync } from '@/components/offline/OfflineSyncProvider';
import { OfflineSnapshotView, type OfflineViewSection } from '@/components/offline/OfflineSnapshotView';
import type { Locale } from '@/lib/i18n/config';
import type { OfflineFarmSnapshot } from '@/lib/offline/offline-snapshot';
import { getSnapshotAge } from '@/lib/offline/offline-snapshot';
import { formatStorageBytes, type OfflineStorageReadiness } from '@/lib/offline/offline-storage';

type OfflineWorkspaceProps = {
  farmId: string;
  locale: Locale;
  snapshot: OfflineFarmSnapshot | null;
  storage: OfflineStorageReadiness;
};

function getSection(pathname: string): OfflineViewSection {
  if (pathname.includes('/animals')) return 'animals';
  if (pathname.includes('/cuaderno')) return 'cuaderno';
  if (pathname.includes('/pastures')) return 'pastures';
  if (pathname.includes('/economy')) return 'economy';
  if (pathname.includes('/tools')) return 'tools';
  return 'overview';
}

function SectionLink({ active, children, onClick }: { active: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-2 text-sm font-semibold transition-colors ${active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
      aria-current={active ? 'page' : undefined}
    >
      {children}
    </button>
  );
}

export function OfflineWorkspace({ farmId, locale, snapshot, storage }: OfflineWorkspaceProps) {
  const { pendingCount } = useOfflineSync();
  const [section, setSection] = useState<OfflineViewSection>(() => (
    typeof window === 'undefined' ? 'overview' : getSection(window.location.pathname)
  ));
  const isGalician = locale === 'gl';
  const labels = useMemo(() => (isGalician
    ? {
        overview: 'Resumo', animals: 'Animais', cuaderno: 'Caderno', pastures: 'Parcelas', economy: 'Economía', tools: 'Ferramentas',
        offline: 'Sen conexión · datos gardados no dispositivo', readonly: 'Modo só lectura',
        serverOnly: 'Gandiño e a análise de documentos precisan conexión.', storage: 'Copia local',
        storageQuota: 'Espazo usado',
        noSnapshot: 'Aínda non hai unha copia offline preparada para esta explotación.', refresh: 'Conéctate para preparar os datos offline', captured: 'Última copia', pending: 'Cambios pendentes',
      }
    : {
        overview: 'Resumen', animals: 'Animales', cuaderno: 'Cuaderno', pastures: 'Parcelas', economy: 'Economía', tools: 'Herramientas',
        offline: 'Sin conexión · datos guardados en el dispositivo', readonly: 'Modo solo lectura',
        serverOnly: 'Gandiño y el análisis de documentos necesitan conexión.', storage: 'Copia local',
        storageQuota: 'Espacio usado',
        noSnapshot: 'Todavía no hay una copia offline preparada para esta explotación.', refresh: 'Conéctate para preparar los datos offline', captured: 'Última copia', pending: 'Cambios pendientes',
      }), [isGalician]);

  useEffect(() => {
    const handlePopState = () => setSection(getSection(window.location.pathname));
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  function chooseSection(nextSection: OfflineViewSection) {
    setSection(nextSection);
    const pathBySection: Record<OfflineViewSection, string> = {
      overview: `/${locale}/dashboard`, animals: `/${locale}/dashboard/animals`, cuaderno: `/${locale}/dashboard/cuaderno`,
      pastures: `/${locale}/dashboard/pastures`, economy: `/${locale}/dashboard/economy`, tools: `/${locale}/dashboard/tools`,
    };
    window.history.pushState({}, '', `${pathBySection[nextSection]}?farm=${encodeURIComponent(farmId)}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }

  const capturedAge = snapshot ? getSnapshotAge(snapshot) : null;
  const storageSummary = `${labels.storage}: ${formatStorageBytes(storage.snapshotBytes, locale)}`;
  const quotaSummary = storage.usedBytes !== null && storage.quotaBytes !== null
    ? `${labels.storageQuota}: ${formatStorageBytes(storage.usedBytes, locale)} / ${formatStorageBytes(storage.quotaBytes, locale)}`
    : null;

  return (
    <section className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:px-8" aria-label={labels.offline}>
      <div className="rounded-3xl border border-primary/25 bg-primary/10 p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-primary">{labels.offline}</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">{labels[section]}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{labels.readonly}</p>
            <p className="mt-2 max-w-2xl text-xs text-muted-foreground">{labels.serverOnly}</p>
          </div>
          <div className="flex flex-wrap justify-end gap-2 text-xs font-medium text-muted-foreground">
            <span className="rounded-full bg-background/70 px-3 py-2">{labels.pending}: {pendingCount}</span>
            <span className="rounded-full bg-background/70 px-3 py-2">{storageSummary}</span>
            {quotaSummary ? <span className="rounded-full bg-background/70 px-3 py-2">{quotaSummary}</span> : null}
            {snapshot ? <span className="rounded-full bg-background/70 px-3 py-2">{labels.captured}: {capturedAge === null ? '—' : new Date(snapshot.capturedAt).toLocaleString(locale)}</span> : null}
          </div>
        </div>
      </div>

      <nav className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label={isGalician ? 'Seccións offline' : 'Secciones offline'}>
        {(['overview', 'animals', 'cuaderno', 'pastures', 'economy', 'tools'] as OfflineViewSection[]).map((item) => (
          <SectionLink key={item} active={section === item} onClick={() => chooseSection(item)}>{labels[item]}</SectionLink>
        ))}
      </nav>

      {snapshot ? (
        <div className="mt-4"><OfflineSnapshotView snapshot={snapshot} section={section} locale={locale} pendingCount={pendingCount} /></div>
      ) : (
        <div className="mt-4 rounded-2xl border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
          <p className="font-semibold text-foreground">{labels.noSnapshot}</p>
          <p className="mt-1">{labels.refresh}</p>
        </div>
      )}
    </section>
  );
}
