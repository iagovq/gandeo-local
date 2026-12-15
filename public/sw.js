const CACHE_NAME = 'gandeo-static-v5';
const OFFLINE_PAGE = '/offline.html';
const backgroundSync = 'gandeo-offline-sync';
const DATABASE_NAME = 'gandeo-offline-outbox';
const DATABASE_VERSION = 2;
const OUTBOX_STORE = 'mutations';
const SNAPSHOT_STORE = 'farmSnapshots';

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      self.skipWaiting(),
      caches.open(CACHE_NAME).then((cache) => cache.add(OFFLINE_PAGE).catch(() => undefined)),
    ]),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME && key !== 'transformers-cache').map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok && response.type === 'basic') {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cachedPage = await caches.match(request);
          return cachedPage || caches.match(OFFLINE_PAGE);
        }),
    );
    return;
  }

  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith('/_next/static/')) {
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    }),
  );
});

function openOutbox() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(OUTBOX_STORE)) {
        request.result.createObjectStore(OUTBOX_STORE, { keyPath: 'clientMutationId' });
      }
      if (!request.result.objectStoreNames.contains(SNAPSHOT_STORE)) {
        request.result.createObjectStore(SNAPSHOT_STORE, { keyPath: 'farmId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('offline_indexeddb_open_failed'));
  });
}

function requestAsPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('offline_indexeddb_request_failed'));
  });
}

async function getOutboxMutations() {
  const database = await openOutbox();
  try {
    const transaction = database.transaction(OUTBOX_STORE, 'readonly');
    const records = await requestAsPromise(transaction.objectStore(OUTBOX_STORE).getAll());
    return records.sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  } finally {
    database.close();
  }
}

async function deleteOutboxMutation(clientMutationId) {
  const database = await openOutbox();
  try {
    const transaction = database.transaction(OUTBOX_STORE, 'readwrite');
    await requestAsPromise(transaction.objectStore(OUTBOX_STORE).delete(clientMutationId));
  } finally {
    database.close();
  }
}

async function markOutboxMutationFailed(clientMutationId, errorCode) {
  const database = await openOutbox();
  try {
    const transaction = database.transaction(OUTBOX_STORE, 'readwrite');
    const store = transaction.objectStore(OUTBOX_STORE);
    const record = await requestAsPromise(store.get(clientMutationId));
    if (!record) return;
    await requestAsPromise(store.put({
      ...record,
      status: 'failed',
      attempts: (record.attempts || 0) + 1,
      lastError: errorCode,
      updatedAt: new Date().toISOString(),
    }));
  } finally {
    database.close();
  }
}

function appendPayload(formData, payload) {
  Object.entries(payload || {}).forEach(([key, value]) => {
    if (Array.isArray(value)) value.forEach((item) => formData.append(key, item));
    else if (value !== null) formData.append(key, String(value));
  });
}

async function replayMutation(record) {
  const formData = new FormData();
  formData.append('operation', record.operation);
  formData.append('farmId', record.farmId);
  formData.append('clientMutationId', record.clientMutationId);
  appendPayload(formData, record.payload);
  if (record.fileBlob && record.fileName) {
    formData.append('file', record.fileBlob, record.fileName);
  }

  for (const attachment of record.attachments || []) {
    formData.append(attachment.field, attachment.blob, attachment.name);
  }

  const response = await fetch('/api/offline-sync', {
    method: 'POST',
    body: formData,
    credentials: 'include',
  });

  if (response.status === 202) throw new Error('offline_sync_pending');

  if (response.ok) {
    await deleteOutboxMutation(record.clientMutationId);
    return;
  }

  if (response.status === 409 || response.status === 422) {
    await markOutboxMutationFailed(record.clientMutationId, `offline_sync_${response.status}`);
    return;
  }
  throw new Error(`offline_sync_${response.status}`);
}

async function replayOutbox() {
  const records = await getOutboxMutations();
  for (const record of records) if (record.status !== 'failed') await replayMutation(record);
}

self.addEventListener('sync', (event) => {
  if (event.tag !== backgroundSync) return;
  event.waitUntil(
    (self.navigator?.locks ? self.navigator.locks.request('gandeo-offline-outbox-flush', { ifAvailable: true }, async lock => { if (lock) await replayOutbox(); }) : replayOutbox())
      .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .then((clients) => {
        clients.forEach((client) => client.postMessage({ type: 'gandeo:offline-sync' }));
      }),
  );
});
