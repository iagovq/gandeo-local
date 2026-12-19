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

import { usePathname } from 'next/navigation';

import { appendOfflineFormPayload, type OfflineFormPayload } from '@/lib/offline/form-payload';
import { deriveSyncStatus, type SyncStatus } from '@/lib/offline/sync-state';
import type { OfflineOperation } from '@/lib/offline/offline-operation';
import { shouldExposeAppManifest } from '@/lib/pwa/installability';

const DATABASE_NAME = 'gandeo-offline-outbox';
const DATABASE_VERSION = 2;
const OUTBOX_STORE = 'mutations';
const SNAPSHOT_STORE = 'farmSnapshots';
const SYNC_TAG = 'gandeo-offline-sync';

export type OfflinePayload = OfflineFormPayload;

type StoredOfflineMutation = {
  clientMutationId: string;
  operation: OfflineOperation;
  farmId: string;
  payload: OfflinePayload;
  attachments?: Array<{ field: string; blob: Blob; name: string }>;
  fileBlob?: Blob;
  fileName?: string;
  fileType?: string;
  createdAt: string;
  attempts: number;
  status: 'pending' | 'failed';
  lastError?: string;
};

export type OfflinePendingMutation = {
  clientMutationId: string;
  operation: OfflineOperation;
  farmId: string;
  createdAt: string;
  attempts: number;
  status: 'pending' | 'failed';
  lastError?: string;
};

export type QueueOfflineMutationInput = {
  operation: OfflineOperation;
  farmId: string;
  payload: OfflinePayload;
  file?: File;
  files?: Array<{ field: string; file: File }>;
  clientMutationId?: string;
};

type OfflineSyncContextValue = {
  isOnline: boolean;
  pendingCount: number;
  pendingMutations: OfflinePendingMutation[];
  status: SyncStatus;
  lastSyncedAt: string | null;
  queueOfflineMutation: (input: QueueOfflineMutationInput) => Promise<string>;
  retrySync: () => Promise<void>;
  discardFailedMutation: (id: string) => Promise<void>;
};

const OfflineSyncContext = createContext<OfflineSyncContextValue | null>(null);

function requestAsPromise<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('offline_indexeddb_error'));
  });
}

function openOutbox() {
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

async function getOutboxMutations() {
  const database = await openOutbox();
  try {
    const transaction = database.transaction(OUTBOX_STORE, 'readonly');
    const records = await requestAsPromise(
      transaction.objectStore(OUTBOX_STORE).getAll() as IDBRequest<StoredOfflineMutation[]>,
    );
    return records.sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  } finally {
    database.close();
  }
}

async function putOutboxMutation(record: StoredOfflineMutation) {
  const database = await openOutbox();
  try {
    const transaction = database.transaction(OUTBOX_STORE, 'readwrite');
    await requestAsPromise(transaction.objectStore(OUTBOX_STORE).put(record));
  } finally {
    database.close();
  }
}

async function deleteOutboxMutation(clientMutationId: string) {
  const database = await openOutbox();
  try {
    const transaction = database.transaction(OUTBOX_STORE, 'readwrite');
    await requestAsPromise(transaction.objectStore(OUTBOX_STORE).delete(clientMutationId));
  } finally {
    database.close();
  }
}

async function registerBackgroundSync() {
  if (process.env.NEXT_PUBLIC_GANDEO_DESKTOP === '1' || !('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.ready;
  const syncManager = (registration as ServiceWorkerRegistration & {
    sync?: { register: (tag: string) => Promise<void> };
  }).sync;
  if (syncManager) {
    await syncManager.register(SYNC_TAG);
  }
}


async function sendMutation(record: StoredOfflineMutation) {
  const formData = new FormData();
  formData.append('operation', record.operation);
  formData.append('farmId', record.farmId);
  formData.append('clientMutationId', record.clientMutationId);
  appendOfflineFormPayload(formData, record.payload);

  if (record.fileBlob && record.fileName) {
    const file = new File([record.fileBlob], record.fileName, {
      type: record.fileType || record.fileBlob.type || 'application/octet-stream',
    });
    formData.append('file', file);
  }

  for (const attachment of record.attachments ?? []) formData.append(attachment.field, attachment.blob, attachment.name);

  return fetch('/api/offline-sync', {
    method: 'POST',
    body: formData,
    credentials: 'include',
  });
}

export function OfflineSyncProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState(() =>
    process.env.NEXT_PUBLIC_GANDEO_DESKTOP === '1' || typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingMutations, setPendingMutations] = useState<OfflinePendingMutation[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [showSynced, setShowSynced] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const syncInFlight = useRef(false);
  const syncedTimer = useRef<number | null>(null);

  const refreshCount = useCallback(async () => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) return 0;
    try {
      const records = await getOutboxMutations();
      setPendingMutations(records.map(({ clientMutationId, operation, farmId, createdAt, attempts, status, lastError }) => ({
        clientMutationId,
        operation,
        farmId,
        createdAt,
        attempts,
        status,
        lastError,
      })));
      setPendingCount(records.length);
      return records.length;
    } catch {
      setHasError(true);
      setPendingMutations([]);
      return 0;
    }
  }, []);

  const flushQueue = useCallback(async () => {
    if (typeof window === 'undefined' || !navigator.onLine || syncInFlight.current) return;
    syncInFlight.current = true;
    const run = async () => {
    setIsSyncing(true);
    setHasError(false);

    let removed = 0;
    let encounteredError = false;

    try {
      const records = await getOutboxMutations();
      setPendingCount(records.length);
      setPendingMutations(records.map(({ clientMutationId, operation, farmId, createdAt, attempts, status, lastError }) => ({
        clientMutationId,
        operation,
        farmId,
        createdAt,
        attempts,
        status,
        lastError,
      })));

      for (const record of records) {
        if (record.status === 'failed') { encounteredError = true; continue; }
        try {
          const response = await sendMutation(record);
          if (response.status === 202) {
            encounteredError = true;
            break;
          }
          if (response.ok) {
            await deleteOutboxMutation(record.clientMutationId);
            removed += 1;
            continue;
          }

          if (response.status === 409 || response.status === 422) {
            await putOutboxMutation({
              ...record,
              status: 'failed',
              attempts: record.attempts + 1,
              lastError: `http_${response.status}`,
            });
            encounteredError = true;
            continue;
          }

          encounteredError = true;
          break;
        } catch {
          setIsOnline(false);
          encounteredError = true;
          break;
        }
      }

      const remaining = await refreshCount();
      setHasError(encounteredError);

      if (removed > 0 && !encounteredError) {
        setLastSyncedAt(new Date().toISOString());
        setShowSynced(true);
        window.dispatchEvent(new CustomEvent('gandeo:offline-sync-complete'));
        if (syncedTimer.current) window.clearTimeout(syncedTimer.current);
        syncedTimer.current = window.setTimeout(() => setShowSynced(false), 2500);
      }

      if (remaining === 0 && !encounteredError) setHasError(false);
    } catch {
      setHasError(true);
    } finally {
      setIsSyncing(false);
    }
    };
    try {
      if (navigator.locks) await navigator.locks.request('gandeo-offline-outbox-flush', { ifAvailable: true }, async lock => { if (lock) await run(); });
      else await run();
    } finally { syncInFlight.current = false; }

  }, [refreshCount]);

  const queueOfflineMutation = useCallback(
    async (input: QueueOfflineMutationInput) => {
      if (typeof window === 'undefined' || !('indexedDB' in window)) {
        throw new Error('offline_storage_unavailable');
      }

      const clientMutationId = input.clientMutationId ?? crypto.randomUUID();
      const record: StoredOfflineMutation = {
        clientMutationId,
        operation: input.operation,
        farmId: input.farmId,
        payload: input.payload,
        attachments: input.files?.map(({ field, file }) => ({ field, blob: file.slice(0, file.size, file.type), name: file.name })),
        fileBlob: input.file ? input.file.slice(0, input.file.size, input.file.type) : undefined,
        fileName: input.file?.name,
        fileType: input.file?.type,
        createdAt: new Date().toISOString(),
        attempts: 0,
        status: 'pending',
      };

      await putOutboxMutation(record);
      setHasError(false);
      await refreshCount();
      void registerBackgroundSync().catch(() => undefined);
      if (navigator.onLine) void flushQueue();
      return clientMutationId;
    },
    [flushQueue, refreshCount],
  );

  const retrySync = useCallback(async () => {
    setHasError(false);
    await flushQueue();
  }, [flushQueue]);

  const discardFailedMutation = useCallback(async (id: string) => {
    const record = (await getOutboxMutations()).find(item => item.clientMutationId === id);
    if (!record) return;
    if (record.status !== 'failed') throw new Error('offline_discard_requires_rejected_mutation');
    await deleteOutboxMutation(id);
    await refreshCount();
  }, [refreshCount]);

  const pathname = usePathname();
  const hasInitializedAppRef = useRef(false);
  const swRegisteredRef = useRef(false);
  const isAppSurface = shouldExposeAppManifest({
    host: typeof window !== 'undefined' ? window.location.host : undefined,
    pathname: pathname ?? (typeof window !== 'undefined' ? window.location.pathname : ''),
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOnline = () => {
      setIsOnline(true);
      if (isAppSurface) void flushQueue();
    };
    const handleOffline = () => setIsOnline(process.env.NEXT_PUBLIC_GANDEO_DESKTOP === '1');

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if (!isAppSurface) {
      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }

    let initialRefresh: number | null = null;
    if (!hasInitializedAppRef.current) {
      hasInitializedAppRef.current = true;
      initialRefresh = window.setTimeout(() => {
        void refreshCount().then((count) => {
          if (navigator.onLine && count > 0) void flushQueue();
        });
      }, 0);
    }

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === 'gandeo:offline-sync') void flushQueue();
    };

    navigator.serviceWorker?.addEventListener('message', handleServiceWorkerMessage);
    if (!swRegisteredRef.current && process.env.NEXT_PUBLIC_GANDEO_DESKTOP !== '1' && process.env.NEXT_PUBLIC_GANDEO_LOCAL !== '1') {
      swRegisteredRef.current = true;
      void navigator.serviceWorker?.register('/sw.js', { scope: '/' })
        .then((registration) => registration.update())
        .catch(() => undefined);
    }

    return () => {
      if (initialRefresh !== null) window.clearTimeout(initialRefresh);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      navigator.serviceWorker?.removeEventListener('message', handleServiceWorkerMessage);
      if (syncedTimer.current) window.clearTimeout(syncedTimer.current);
    };
  }, [flushQueue, isAppSurface, refreshCount]);

  const value = useMemo<OfflineSyncContextValue>(
    () => ({
      isOnline,
      pendingCount,
      pendingMutations,
      status: deriveSyncStatus({
        isOnline,
        isSyncing,
        pendingCount,
        hasError,
        showSynced,
      }),
      lastSyncedAt,
      queueOfflineMutation,
      retrySync,
      discardFailedMutation,
    }),
    [hasError, isOnline, isSyncing, lastSyncedAt, pendingCount, pendingMutations, queueOfflineMutation, retrySync, discardFailedMutation, showSynced],
  );

  return <OfflineSyncContext.Provider value={value}>{children}</OfflineSyncContext.Provider>;
}

export function useOfflineSync() {
  const context = useContext(OfflineSyncContext);
  if (!context) throw new Error('useOfflineSync must be used inside OfflineSyncProvider');
  return context;
}
