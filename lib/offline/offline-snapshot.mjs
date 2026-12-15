export const OFFLINE_SNAPSHOT_SCHEMA_VERSION = 2;

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasString(value) {
  return typeof value === 'string' && value.length > 0;
}

function isCollection(value) {
  return Array.isArray(value) || isRecord(value);
}

function isDairyBlock(value) {
  return isRecord(value)
    && ['available', 'empty', 'unavailable'].includes(value.status)
    && Object.prototype.hasOwnProperty.call(value, 'operations')
    && Object.prototype.hasOwnProperty.call(value, 'commercial')
    && Object.prototype.hasOwnProperty.call(value, 'advanced')
    && Object.prototype.hasOwnProperty.call(value, 'processing');
}

export function redactOfflineDocuments(documents) {
  if (!Array.isArray(documents)) return [];
  return documents.filter(isRecord).map((document) => {
    const safeDocument = { ...document };
    delete safeDocument.uploadedBy;
    delete safeDocument.deletedBy;
    const files = safeDocument.files;
    return {
      ...safeDocument,
      files: Array.isArray(files) ? files.filter(isRecord).map((file) => {
        const safeFile = { ...file };
        delete safeFile.bucket;
        delete safeFile.storagePath;
        delete safeFile.uploadedBy;
        return safeFile;
      }) : [],
    };
  });
}

export function isOfflineFarmSnapshot(value) {
  if (!isRecord(value)) return false;

  return (
    value.schemaVersion === OFFLINE_SNAPSHOT_SCHEMA_VERSION
    && hasString(value.farmId)
    && hasString(value.capturedAt)
    && (value.locale === 'es' || value.locale === 'gl')
    && isRecord(value.farm)
    && Array.isArray(value.animals)
    && Array.isArray(value.lots)
    && isCollection(value.health)
    && isCollection(value.reproduction)
    && Array.isArray(value.weights)
    && Array.isArray(value.documents)
    && Array.isArray(value.cuaderno)
    && isCollection(value.pastures)
    && isRecord(value.economy)
    && Array.isArray(value.calendar)
    && Array.isArray(value.lotMemberships)
    && Array.isArray(value.alerts)
    && isDairyBlock(value.dairy)
    && isRecord(value.sourceStatus)
  );
}

export function isUsableOfflineSnapshot(value, farmId) {
  return isOfflineFarmSnapshot(value) && value.farmId === farmId;
}

export function selectSnapshotFarm(farms, farmId) {
  if (!Array.isArray(farms) || typeof farmId !== 'string') return null;
  return farms.find((farm) => farm && farm.id === farmId) ?? null;
}

export function getSnapshotAge(snapshot, now = new Date()) {
  if (!isOfflineFarmSnapshot(snapshot) || !(now instanceof Date) || Number.isNaN(now.getTime())) {
    return null;
  }

  const capturedAt = Date.parse(snapshot.capturedAt);
  if (Number.isNaN(capturedAt)) return null;

  return Math.max(0, now.getTime() - capturedAt);
}
