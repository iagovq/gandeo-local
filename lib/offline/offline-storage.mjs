function normalizeBytes(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

export function getJsonByteSize(value) {
  let serialized;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return 0;
  }

  if (serialized === undefined) return 0;
  return new TextEncoder().encode(serialized).byteLength;
}

export function formatStorageBytes(bytes, locale = 'es') {
  const normalized = normalizeBytes(bytes);
  if (normalized < 1024) return `${normalized} B`;

  const units = ['KB', 'MB', 'GB'];
  let value = normalized;
  let unitIndex = -1;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const maximumFractionDigits = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toLocaleString(locale, { maximumFractionDigits })} ${units[unitIndex]}`;
}

/**
 * @param {{ snapshotBytes?: number, estimate?: { usage?: number, quota?: number } | null }} input
 */
export function getStorageReadiness(input = {}) {
  const { snapshotBytes = 0, estimate = null } = input;
  const normalizedSnapshotBytes = normalizeBytes(snapshotBytes);
  const usedBytes = estimate && Number.isFinite(estimate.usage) ? normalizeBytes(estimate.usage) : null;
  const quotaBytes = estimate && Number.isFinite(estimate.quota) ? normalizeBytes(estimate.quota) : null;
  const availableBytes = usedBytes !== null && quotaBytes !== null
    ? Math.max(0, quotaBytes - usedBytes)
    : null;

  return {
    snapshotBytes: normalizedSnapshotBytes,
    usedBytes,
    quotaBytes,
    availableBytes,
  };
}
