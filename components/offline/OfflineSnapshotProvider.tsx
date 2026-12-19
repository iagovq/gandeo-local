'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  getSnapshotAge,
  isUsableOfflineSnapshot,
  type OfflineFarmSnapshot,
  type OfflineSnapshotStatus,
} from '@/lib/offline/offline-snapshot';
import {
  getJsonByteSize,
  getStorageReadiness,
  type OfflineStorageReadiness,
} from '@/lib/offline/offline-storage';
import type { Locale } from '@/lib/i18n/config';

const DATABASE_NAME = 'gandeo-offline-outbox';
const DATABASE_VERSION = 2;
const OUTBOX_STORE = 'mutations';
const SNAPSHOT_STORE = 'farmSnapshots';
const SNAPSHOT_STALE_AFTER_MS = 24 * 60 * 60 * 1000;
const SNAPSHOT_BACKGROUND_FRESH_MS = 15 * 60 * 1000;

type OfflineSnapshotContextValue = {
  snapshot: OfflineFarmSnapshot | null;
  status: OfflineSnapshotStatus;
  isPreparing: boolean;
  storage: OfflineStorageReadiness;
  refreshSnapshot: (farmId: string, locale: Locale) => Promise<OfflineFarmSnapshot>;
  clearFarmSnapshot: (farmId: string) => Promise<void>;
};

const OfflineSnapshotContext = createContext<OfflineSnapshotContextValue | null>(null);

function requestAsPromise<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('offline_indexeddb_error'));
  });
}

function openOfflineDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(OUTBOX_STORE)) {
        database.createObjectStore(OUTBOX_STORE, { keyPath: 'clientMutationId' });
      }
      if (!database.objectStoreNames.contains(SNAPSHOT_STORE)) {
        database.createObjectStore(SNAPSHOT_STORE, { keyPath: 'farmId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('offline_indexeddb_open_failed'));
  });
}

async function readFarmSnapshot(farmId: string) {
  const database = await openOfflineDatabase();
  try {
    const transaction = database.transaction(SNAPSHOT_STORE, 'readonly');
    return await requestAsPromise(
      transaction.objectStore(SNAPSHOT_STORE).get(farmId) as IDBRequest<OfflineFarmSnapshot | undefined>,
    ) ?? null;
  } finally {
    database.close();
  }
}

async function writeFarmSnapshot(snapshot: OfflineFarmSnapshot) {
  const database = await openOfflineDatabase();
  try {
    const transaction = database.transaction(SNAPSHOT_STORE, 'readwrite');
    await requestAsPromise(transaction.objectStore(SNAPSHOT_STORE).put(snapshot));
  } finally {
    database.close();
  }
}

async function deleteFarmSnapshot(farmId: string) {
  const database = await openOfflineDatabase();
  try {
    const transaction = database.transaction(SNAPSHOT_STORE, 'readwrite');
    await requestAsPromise(transaction.objectStore(SNAPSHOT_STORE).delete(farmId));
  } finally {
    database.close();
  }
}

function getCachedStatus(snapshot: OfflineFarmSnapshot | null): OfflineSnapshotStatus {
  if (!snapshot) return 'unavailable';
  const age = getSnapshotAge(snapshot);
  return age !== null && age <= SNAPSHOT_STALE_AFTER_MS ? 'ready' : 'stale';
}

function getRouteContext() {
  if (typeof window === 'undefined') return null;
  if (/\/demo\/farm\/?$/.test(window.location.pathname)) return null;
  const farmId = new URLSearchParams(window.location.search).get('farm')?.trim();
  if (!farmId) return null;
  const documentLocale = document.documentElement.lang;
  const locale: Locale = documentLocale === 'gl' ? 'gl' : 'es';
  return { farmId, locale };
}

function rememberActiveFarm(farmId: string) {
  try {
    window.localStorage.setItem('gandeo-active-farm-id', farmId);
  } catch {
    // localStorage is an optional enhancement for the standalone offline shell.
  }
}

async function getBrowserStorageEstimate() {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
  try {
    return await navigator.storage.estimate();
  } catch {
    return null;
  }
}

export function OfflineSnapshotProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<OfflineFarmSnapshot | null>(null);
  const [status, setStatus] = useState<OfflineSnapshotStatus>('idle');
  const [isPreparing, setIsPreparing] = useState(false);
  const [storage, setStorage] = useState<OfflineStorageReadiness>(() => getStorageReadiness());
  const activeFarmId = useRef<string | null>(null);
  const activeLocale = useRef<Locale>('es');
  const requestSequence = useRef(0);

  const refreshStorageReadiness = useCallback(async (farmId: string | null, nextSnapshot: OfflineFarmSnapshot | null) => {
    const estimate = await getBrowserStorageEstimate();
    const readiness = getStorageReadiness({
      snapshotBytes: nextSnapshot ? getJsonByteSize(nextSnapshot) : 0,
      estimate,
    });
    if (farmId === null || activeFarmId.current === farmId) setStorage(readiness);
    return readiness;
  }, []);

  const hydrateFarmSnapshot = useCallback(async (farmId: string) => {
    const cached = await readFarmSnapshot(farmId);
    if (activeFarmId.current !== farmId) return cached;
    setSnapshot(cached);
    setStatus(getCachedStatus(cached));
    void refreshStorageReadiness(farmId, cached);
    return cached;
  }, [refreshStorageReadiness]);

  const refreshSnapshot = useCallback(async (farmId: string, locale: Locale) => {
    const normalizedFarmId = farmId.trim();
    if (!normalizedFarmId) throw new Error('offline_snapshot_farm_required');

    activeFarmId.current = normalizedFarmId;
    activeLocale.current = locale;
    rememberActiveFarm(normalizedFarmId);
    const currentRequest = requestSequence.current + 1;
    requestSequence.current = currentRequest;
    setIsPreparing(true);

    let cached: OfflineFarmSnapshot | null = null;
    try {
      cached = await hydrateFarmSnapshot(normalizedFarmId);

      if (!navigator.onLine) {
        throw new Error('offline_snapshot_requires_connection');
      }

      setStatus('loading');
      const response = await fetch(
        `/api/offline-snapshot?farmId=${encodeURIComponent(normalizedFarmId)}&locale=${encodeURIComponent(locale)}`,
        { credentials: 'include', cache: 'no-store' },
      );
      const body = await response.json().catch(() => null) as { snapshot?: unknown } | null;
      const nextSnapshot = body?.snapshot;

      if (!response.ok || !isUsableOfflineSnapshot(nextSnapshot, normalizedFarmId)) {
        throw new Error(response.ok ? 'offline_snapshot_invalid' : `offline_snapshot_http_${response.status}`);
      }

      await writeFarmSnapshot(nextSnapshot);
      if (requestSequence.current === currentRequest && activeFarmId.current === normalizedFarmId) {
        setSnapshot(nextSnapshot);
        setStatus('ready');
        await refreshStorageReadiness(normalizedFarmId, nextSnapshot);
      }
      return nextSnapshot;
    } catch (error) {
      if (requestSequence.current === currentRequest && activeFarmId.current === normalizedFarmId) {
        setSnapshot(cached);
        setStatus(cached ? 'stale' : 'unavailable');
      }
      throw error;
    } finally {
      if (requestSequence.current === currentRequest) setIsPreparing(false);
    }
  }, [hydrateFarmSnapshot, refreshStorageReadiness]);

  const clearFarmSnapshot = useCallback(async (farmId: string) => {
    await deleteFarmSnapshot(farmId);
    if (activeFarmId.current === farmId) {
      setSnapshot(null);
      setStatus('unavailable');
      void refreshStorageReadiness(farmId, null);
    }
  }, [refreshStorageReadiness]);

  useEffect(() => {
    // Desktop and local open-source mode already have the full database locally.
    if (process.env.NEXT_PUBLIC_GANDEO_DESKTOP === '1' || process.env.NEXT_PUBLIC_GANDEO_LOCAL === '1') return;

    let idleHandle: number | null = null;
    let timeoutHandle: number | null = null;

    const cancelDeferredRefresh = () => {
      if (idleHandle !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
        idleHandle = null;
      }
      if (timeoutHandle !== null) {
        window.clearTimeout(timeoutHandle);
        timeoutHandle = null;
      }
    };

    const scheduleBackgroundRefresh = (farmId: string, locale: Locale) => {
      cancelDeferredRefresh();
      const run = () => {
        idleHandle = null;
        timeoutHandle = null;
        if (!navigator.onLine || activeFarmId.current !== farmId) return;
        void refreshSnapshot(farmId, locale).catch(() => undefined);
      };
      if (typeof window.requestIdleCallback === 'function') {
        idleHandle = window.requestIdleCallback(run, { timeout: 4000 });
      } else {
        timeoutHandle = window.setTimeout(run, 2500);
      }
    };

    const syncRouteSnapshot = (event?: Event) => {
      const eventFarmId = event instanceof CustomEvent && typeof event.detail?.farmId === 'string'
        ? event.detail.farmId.trim()
        : null;
      const routeContext = getRouteContext();
      const farmId = eventFarmId || routeContext?.farmId;
      if (!farmId) return;
      const locale = routeContext?.locale ?? activeLocale.current;
      activeFarmId.current = farmId;
      activeLocale.current = locale;
      rememberActiveFarm(farmId);

      // Hydrate from IndexedDB first and only trigger a deferred network refresh
      // if no fresh snapshot (< 15 min) exists, avoiding a 40-query burst on every load.
      void hydrateFarmSnapshot(farmId)
        .then((cached) => {
          if (activeFarmId.current !== farmId || !navigator.onLine) return;
          const age = cached ? getSnapshotAge(cached) : null;
          if (age !== null && age < SNAPSHOT_BACKGROUND_FRESH_MS) return;
          scheduleBackgroundRefresh(farmId, locale);
        })
        .catch(() => {
          if (activeFarmId.current === farmId && navigator.onLine) {
            scheduleBackgroundRefresh(farmId, locale);
          }
        });
    };

    const refreshActiveSnapshot = () => {
      if (!navigator.onLine || !activeFarmId.current) return;
      void refreshSnapshot(activeFarmId.current, activeLocale.current).catch(() => undefined);
    };

    const handleOffline = () => {
      cancelDeferredRefresh();
      if (activeFarmId.current) void hydrateFarmSnapshot(activeFarmId.current).catch(() => setStatus('unavailable'));
    };

    window.addEventListener('online', refreshActiveSnapshot);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('popstate', syncRouteSnapshot);
    window.addEventListener('gandeo:farm-changed', syncRouteSnapshot);
    window.addEventListener('gandeo:offline-sync-complete', refreshActiveSnapshot);
    syncRouteSnapshot();

    return () => {
      cancelDeferredRefresh();
      window.removeEventListener('online', refreshActiveSnapshot);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('popstate', syncRouteSnapshot);
      window.removeEventListener('gandeo:farm-changed', syncRouteSnapshot);
      window.removeEventListener('gandeo:offline-sync-complete', refreshActiveSnapshot);
    };
  }, [hydrateFarmSnapshot, refreshSnapshot, refreshStorageReadiness]);

  const value = useMemo<OfflineSnapshotContextValue>(
    () => ({ snapshot, status, isPreparing, storage, refreshSnapshot, clearFarmSnapshot }),
    [clearFarmSnapshot, isPreparing, refreshSnapshot, snapshot, status, storage],
  );

  return <OfflineSnapshotContext.Provider value={value}>{children}</OfflineSnapshotContext.Provider>;
}

export function useOfflineSnapshot() {
  const context = useContext(OfflineSnapshotContext);
  if (!context) throw new Error('useOfflineSnapshot must be used inside OfflineSnapshotProvider');
  return context;
}
