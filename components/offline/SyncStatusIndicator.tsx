'use client';

import { AlertCircle, ArrowUp, Check, CloudOff } from 'lucide-react';

import type { SyncStatus } from '@/lib/offline/sync-state';

const statusCopy: Record<Exclude<SyncStatus, 'idle'>, { es: string; gl: string }> = {
  offline: { es: 'Sin conexión. Los cambios se guardarán en este dispositivo.', gl: 'Sen conexión. Os cambios gardaranse neste dispositivo.' },
  pending: { es: 'Hay cambios pendientes de sincronizar.', gl: 'Hai cambios pendentes de sincronizar.' },
  syncing: { es: 'Sincronizando cambios…', gl: 'Sincronizando cambios…' },
  synced: { es: 'Cambios sincronizados', gl: 'Cambios sincronizados' },
  error: { es: 'Hay cambios pendientes de sincronizar.', gl: 'Hai cambios pendentes de sincronizar.' },
};

export function SyncStatusIndicator({
  status,
  locale,
}: {
  status: SyncStatus;
  locale: 'es' | 'gl';
}) {
  if (status === 'idle') return null;

  const Icon = status === 'offline' || status === 'pending'
    ? CloudOff
    : status === 'syncing'
      ? ArrowUp
      : status === 'synced'
        ? Check
        : AlertCircle;
  const label = statusCopy[status][locale];

  return (
    <span
      aria-label={label}
      data-sync-status={status}
      className={`gandeo-motion-sync-badge absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full border-2 border-primary bg-background shadow-sm motion-reduce:animate-none motion-reduce:transition-none ${
        status === 'synced' ? 'text-success' : status === 'error' ? 'text-danger' : 'text-primary'
      }`}
      title={label}
    >
      <Icon aria-hidden="true" className="gandeo-motion-sync-icon h-2.5 w-2.5 motion-reduce:animate-none" strokeWidth={2.5} />
    </span>
  );
}

export { statusCopy };
