export type PastureCoordinates = { lat: number; lng: number };

function numberOrNull(value: string | number | null | undefined) {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function geoJsonPointCoordinates(value: unknown): PastureCoordinates | null {
  if (!value || typeof value !== 'object') return null;
  const point = value as { type?: unknown; coordinates?: unknown };
  if (point.type !== 'Point' || !Array.isArray(point.coordinates) || point.coordinates.length < 2) return null;
  const lng = numberOrNull(point.coordinates[0] as string | number | null);
  const lat = numberOrNull(point.coordinates[1] as string | number | null);
  return lat != null && lng != null ? { lat, lng } : null;
}

export function getPastureCoordinates(pasture: { centroidLat: string | number | null; centroidLng: string | number | null; coordinates?: unknown }): PastureCoordinates | null {
  const lat = numberOrNull(pasture.centroidLat);
  const lng = numberOrNull(pasture.centroidLng);
  return lat != null && lng != null ? { lat, lng } : geoJsonPointCoordinates(pasture.coordinates);
}
