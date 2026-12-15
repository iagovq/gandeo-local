export type PreferredLocale = 'es' | 'gl';

export function normalizePreferredLocale(value: unknown): PreferredLocale | null {
  return value === 'es' || value === 'gl' ? value : null;
}
