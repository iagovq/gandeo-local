export type CuadernoEntrySource =
  | 'document'
  | 'transaction'
  | 'animal'
  | 'animal_event'
  | 'animal_note'
  | 'lot_membership'
  | 'treatment'
  | 'heat'
  | 'breeding'
  | 'pregnancy'
  | 'birth'
  | 'weight'
  | 'feed'
  | 'feed_record'
  | 'field_activity'
  | 'field_task'
  | 'grazing_occupation'
  | 'pasture_rotation'
  | 'dairy'
  | 'calendar';

export type CuadernoEntryCategory =
  | 'animals'
  | 'health'
  | 'reproduction'
  | 'feeding'
  | 'field'
  | 'documents'
  | 'economy'
  | 'dairy'
  | 'planning';

export type CuadernoEntry = {
  id: string;
  farmId: string;
  pastureId: string | null;
  pastureName: string | null;
  source: CuadernoEntrySource;
  category: CuadernoEntryCategory;
  occurredAt: string;
  title: string;
  description: string;
  icon: string;
  status: string | null;
  entityId: string | null;
  href: string | null;
  evidenceCount?: number;
  evidenceAssets?: Array<{
    id: string;
    originalFilename: string;
    mimeType: string | null;
    sizeBytes: number | null;
  }>;
};

export type CuadernoTimelineOptions = {
  farmId?: string;
  since?: string | null;
  until?: string | null;
  limit?: number;
};

export function buildCuadernoTimeline(
  entries: readonly CuadernoEntry[],
  options: CuadernoTimelineOptions = {},
): CuadernoEntry[] {
  const seen = new Set<string>();
  const since = options.since ? new Date(options.since).getTime() : null;
  const until = options.until ? new Date(options.until).getTime() : null;

  const filtered = entries.filter((entry) => {
    if (options.farmId && entry.farmId !== options.farmId) return false;

    const timestamp = new Date(entry.occurredAt).getTime();
    if (!Number.isFinite(timestamp)) return false;
    if (since != null && timestamp < since) return false;
    if (until != null && timestamp > until) return false;

    const key = `${entry.source}:${entry.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  filtered.sort((a, b) => {
    const difference = new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime();
    return difference;
  });

  if (options.limit == null) return filtered;
  return filtered.slice(0, Math.max(0, options.limit));
}
