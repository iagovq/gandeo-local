'use client';

import { useEffect, useState, type ReactNode } from 'react';

import { OfflineWorkspace } from '@/components/offline/OfflineWorkspace';
import { useOfflineSnapshot } from '@/components/offline/OfflineSnapshotProvider';
import { useOfflineSync } from '@/components/offline/OfflineSyncProvider';
import type { Locale } from '@/lib/i18n/config';
import { isUsableOfflineSnapshot } from '@/lib/offline/offline-snapshot';

type OfflineRouteGateProps = {
  farmId: string | undefined;
  locale: Locale;
  children: ReactNode;
};

export function OfflineRouteGate({ farmId, locale, children }: OfflineRouteGateProps) {
  const { isOnline } = useOfflineSync();
  const { snapshot, storage } = useOfflineSnapshot();
  const [browserOnline, setBrowserOnline] = useState(() => (
    typeof navigator === 'undefined' ? true : navigator.onLine
  ));

  useEffect(() => {
    const handleOnline = () => setBrowserOnline(true);
    const handleOffline = () => setBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (process.env.NEXT_PUBLIC_GANDEO_DESKTOP === '1') return children;
  if (isOnline && browserOnline) return children;
  if (!farmId) return children;

  return (
    <OfflineWorkspace
      farmId={farmId}
      locale={locale}
      snapshot={isUsableOfflineSnapshot(snapshot, farmId) ? snapshot : null}
      storage={storage}
    />
  );
}
