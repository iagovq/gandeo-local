import {
  getSnapshotAge as getRuntimeSnapshotAge,
  isOfflineFarmSnapshot as isRuntimeOfflineFarmSnapshot,
  selectSnapshotFarm as selectRuntimeSnapshotFarm,
  isUsableOfflineSnapshot as isRuntimeUsableOfflineSnapshot,
  OFFLINE_SNAPSHOT_SCHEMA_VERSION,
  redactOfflineDocuments as redactRuntimeOfflineDocuments,
} from './offline-snapshot.mjs';

export { OFFLINE_SNAPSHOT_SCHEMA_VERSION };

export type OfflineFarmRecord = Record<string, unknown>;
export type OfflineAnimalRecord = Record<string, unknown>;
export type OfflineLotRecord = Record<string, unknown>;
export type OfflineHealthRecord = Record<string, unknown>;
export type OfflineReproductionRecord = Record<string, unknown>;
export type OfflineWeightRecord = Record<string, unknown>;
export type OfflineDocumentSummary = Record<string, unknown>;
export type OfflineCuadernoRecord = Record<string, unknown>;
export type OfflinePastureRecord = Record<string, unknown>;
export type OfflineEconomySnapshot = Record<string, unknown>;
export type OfflineCalendarRecord = Record<string, unknown>;
export type OfflineDairySnapshot = {
  status: 'available' | 'empty' | 'unavailable';
  operations: Record<string, unknown> | null;
  commercial: Record<string, unknown> | null;
  advanced: Record<string, unknown> | null;
  processing: Record<string, unknown> | null;
};
export type OfflineSnapshotSourceStatus = 'fresh' | 'unavailable';
export type OfflineSnapshotSection = Record<string, unknown> | unknown[];

export type OfflineFarmSnapshot = {
  schemaVersion: typeof OFFLINE_SNAPSHOT_SCHEMA_VERSION;
  farmId: string;
  capturedAt: string;
  locale: 'es' | 'gl';
  farm: OfflineFarmRecord;
  animals: OfflineAnimalRecord[];
  lots: OfflineLotRecord[];
  health: OfflineSnapshotSection;
  reproduction: OfflineSnapshotSection;
  weights: OfflineWeightRecord[];
  documents: OfflineDocumentSummary[];
  cuaderno: OfflineCuadernoRecord[];
  pastures: OfflineSnapshotSection;
  economy: OfflineEconomySnapshot;
  calendar: OfflineCalendarRecord[];
  lotMemberships: Record<string, unknown>[];
  alerts: Record<string, unknown>[];
  dairy: OfflineDairySnapshot;
  sourceStatus: Record<string, OfflineSnapshotSourceStatus>;
};

export type OfflineSnapshotStatus = 'idle' | 'loading' | 'ready' | 'stale' | 'unavailable' | 'error';

export function isOfflineFarmSnapshot(value: unknown): value is OfflineFarmSnapshot {
  return isRuntimeOfflineFarmSnapshot(value);
}

export function isUsableOfflineSnapshot(value: unknown, farmId: string): value is OfflineFarmSnapshot {
  return isRuntimeUsableOfflineSnapshot(value, farmId);
}

export function selectSnapshotFarm<T extends { id?: string }>(farms: T[], farmId: string) {
  return selectRuntimeSnapshotFarm(farms, farmId) as T | null;
}

export function getSnapshotAge(snapshot: OfflineFarmSnapshot, now = new Date()) {
  return getRuntimeSnapshotAge(snapshot, now);
}

export function redactOfflineDocuments(documents: Array<Record<string, unknown>>) {
  return redactRuntimeOfflineDocuments(documents) as OfflineDocumentSummary[];
}
