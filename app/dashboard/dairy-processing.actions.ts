'use server';

import { revalidatePath } from 'next/cache';
import { completeDairyBatch, createDairyBatchDraft, createDairyInventoryMovement, createDairyProduct, withdrawDairyBatch } from '@/lib/domain/dairy-processing/dairy-processing.service';
import { defaultLocale, getLocale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';

function value(formData: FormData, key: string) { return String(formData.get(key) ?? '').trim(); }
function number(formData: FormData, key: string) { const parsed = Number(value(formData, key).replace(',', '.')); if (!Number.isFinite(parsed)) throw new Error(`${key}_invalid`); return parsed; }
function values(formData: FormData, key: string) { return formData.getAll(key).map((item) => String(item).trim()); }
function repeatedNumbers(formData: FormData, key: string) { return formData.getAll(key).map((item) => { const raw = String(item).trim().replace(',', '.'); const parsed = Number(raw); if (!raw || !Number.isFinite(parsed)) throw new Error(`${key}_invalid`); return parsed; }); }
function parseProductUnit(raw: string) {
  const [id, unit, extra] = raw.split(':');
  if (!id || extra !== undefined || !['kg', 'l', 'unit'].includes(unit)) throw new Error('dairy_product_unit_reference_invalid');
  return { id, unit: unit as 'kg' | 'l' | 'unit' };
}
function context(formData: FormData) { return { farmId: value(formData, 'farmId'), locale: getLocale(value(formData, 'locale') || defaultLocale) }; }
function refresh(locale: string) { revalidatePath(localizePath(getLocale(locale), '/dashboard/economy')); }

export async function createDairyProductAction(formData: FormData) { const { farmId, locale } = context(formData); await createDairyProduct(farmId, { name: value(formData, 'name'), category: value(formData, 'category'), baseUnit: value(formData, 'baseUnit'), notes: value(formData, 'notes') }); refresh(locale); }
export async function createDairyBatchAction(formData: FormData) {
  const { farmId, locale } = context(formData);
  const milkSourceKinds = values(formData, 'milkSourceKind');
  const milkReferences = values(formData, 'milkSourceReference');
  const productionRecordIds = values(formData, 'productionRecordId');
  const milkCollectedDates = values(formData, 'milkCollectedAt');
  const milkLiters = repeatedNumbers(formData, 'milkLiters');
  const ingredientNames = values(formData, 'ingredientName');
  const ingredientQuantities = values(formData, 'ingredientQuantity');
  const ingredientUnits = values(formData, 'ingredientUnit');
  const ingredientLots = values(formData, 'ingredientLot');
  const outputLots = values(formData, 'outputLotCode');
  const outputProductIds = values(formData, 'outputProductId');
  const outputQuantities = repeatedNumbers(formData, 'outputQuantity');
  const outputDates = values(formData, 'bestBeforeDate');
  const outputProducts = outputProductIds.map(parseProductUnit);

  if (milkSourceKinds.length !== milkLiters.length || milkReferences.length !== milkLiters.length || productionRecordIds.length !== milkLiters.length || milkCollectedDates.length !== milkLiters.length || outputLots.length !== outputQuantities.length || outputProductIds.length !== outputLots.length) {
    throw new Error('dairy_batch_rows_mismatch');
  }

  await createDairyBatchDraft(farmId, {
    productId: value(formData, 'productId'),
    batchCode: value(formData, 'batchCode'),
    startedAt: value(formData, 'startedAt'),
    processNotes: value(formData, 'processNotes'),
    milkInputs: milkReferences.map((sourceReference, index) => {
      const sourceKind = milkSourceKinds[index];
      if (sourceKind === 'production_record') {
        if (!productionRecordIds[index]) throw new Error('dairy_batch_production_source_required');
        return { sourceKind, productionRecordId: productionRecordIds[index], sourceReference: null, collectedAt: null, liters: milkLiters[index], containsExcludedMilk: false };
      }
      if (sourceKind !== 'manual' || !sourceReference) throw new Error('dairy_batch_external_source_required');
      return { sourceKind: 'manual' as const, sourceReference, collectedAt: milkCollectedDates[index] || null, liters: milkLiters[index], containsExcludedMilk: false };
    }),
    ingredients: ingredientNames.flatMap((name, index) => {
      if (!name) return [];
      const rawQuantity = ingredientQuantities[index]?.replace(',', '.') ?? '';
      const quantity = Number(rawQuantity);
      if (!rawQuantity || !Number.isFinite(quantity)) throw new Error('ingredientQuantity_invalid');
      return [{
        name,
        quantity,
        unit: ingredientUnits[index] as 'kg' | 'g' | 'l' | 'ml' | 'unit',
        supplierLot: ingredientLots[index] || null,
      }];
    }),
    outputs: outputLots.map((lotCode, index) => ({
      productId: outputProducts[index].id,
      lotCode,
      quantity: outputQuantities[index],
      unit: outputProducts[index].unit,
      destination: 'stock' as const,
      bestBeforeDate: outputDates[index] || null,
    })),
  });
  refresh(locale);
}
export async function completeDairyBatchAction(formData: FormData) { const { farmId, locale } = context(formData); await completeDairyBatch(farmId, value(formData, 'batchId')); refresh(locale); }
export async function withdrawDairyBatchAction(formData: FormData) { const { farmId, locale } = context(formData); await withdrawDairyBatch(farmId, value(formData, 'batchId'), value(formData, 'reason')); refresh(locale); }
export async function createDairyInventoryMovementAction(formData: FormData) { const { farmId, locale } = context(formData); const output = parseProductUnit(value(formData, 'movementOutputId')); await createDairyInventoryMovement(farmId, { outputId: output.id, type: value(formData, 'type') as 'sale' | 'own_use' | 'sample' | 'loss' | 'discard' | 'adjustment_in' | 'adjustment_out' | 'return', quantity: number(formData, 'quantity'), unit: output.unit, occurredAt: value(formData, 'occurredAt'), destination: value(formData, 'destination'), allowNegative: formData.get('allowNegative') === 'on', adjustmentReason: value(formData, 'adjustmentReason') }); refresh(locale); }
