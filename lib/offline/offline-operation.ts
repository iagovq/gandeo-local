/**
 * Mutations that are safe to capture while working in the field without a
 * network connection. Accounting and destructive lifecycle actions stay
 * online-only until they have a dedicated conflict/audit workflow.
 */
export const offlineOperations = [
  'document.upload',
  'field.weight.create',
  'field.weight.update',
  'field.weight.bulk',
  'field.treatment.create',
  'field.treatment.update',
  'field.treatment.bulk',
  'field.medication.create',
  'field.medication.update',
  'field.heat.create',
  'field.heat.update',
  'field.breeding.create',
  'field.breeding.update',
  'field.birth.create',
  'field.birth.update',
  'field.gestation.create',
  'field.gestation.update',
  'field.lot.assign',
  'field.cuaderno.create',
] as const;

export type OfflineOperation = (typeof offlineOperations)[number];

export function isOfflineOperation(value: string): value is OfflineOperation {
  return (offlineOperations as readonly string[]).includes(value);
}
