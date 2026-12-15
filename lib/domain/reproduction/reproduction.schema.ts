import type { HeatMethod } from '@/lib/domain/reproduction/reproduction.types';

export const heatMethods = ['visual', 'teaser', 'sensor', 'other'] as const;

export function normalizeHeatMethod(value: unknown): HeatMethod | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (typeof value === 'string' && heatMethods.includes(value as HeatMethod)) {
    return value as HeatMethod;
  }

  throw new Error('heat_method_invalid');
}
