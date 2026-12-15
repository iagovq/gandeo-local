import { DAIRY_PRODUCT_CATEGORIES, DAIRY_PRODUCT_UNITS, type DairyProductCategory, type DairyProductUnit } from './dairy-processing.types.ts';

export function isDairyProductCategory(value: string): value is DairyProductCategory {
  return DAIRY_PRODUCT_CATEGORIES.some((category) => category === value);
}

export function isDairyProductUnit(value: string): value is DairyProductUnit {
  return DAIRY_PRODUCT_UNITS.some((unit) => unit === value);
}
