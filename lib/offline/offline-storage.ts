import {
  formatStorageBytes as formatRuntimeStorageBytes,
  getJsonByteSize as getRuntimeJsonByteSize,
  getStorageReadiness as getRuntimeStorageReadiness,
} from './offline-storage.mjs';

export type StorageEstimateLike = {
  usage?: number;
  quota?: number;
};

export type OfflineStorageReadiness = {
  snapshotBytes: number;
  usedBytes: number | null;
  quotaBytes: number | null;
  availableBytes: number | null;
};

export function getJsonByteSize(value: unknown) {
  return getRuntimeJsonByteSize(value);
}

export function formatStorageBytes(bytes: number, locale: 'es' | 'gl' = 'es') {
  return formatRuntimeStorageBytes(bytes, locale);
}

export function getStorageReadiness(input: {
  snapshotBytes?: number;
  estimate?: StorageEstimateLike | null;
} = {}): OfflineStorageReadiness {
  return getRuntimeStorageReadiness(input) as OfflineStorageReadiness;
}
