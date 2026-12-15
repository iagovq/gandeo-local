import { isDairyProductCategory, isDairyProductUnit } from './dairy-processing.schema.ts';
import type { DairyBatchIngredient, DairyBatchMilkInput, DairyBatchOutput, DairyProduct } from './dairy-processing.types.ts';

function positive(value: number, code: string) {
  if (!Number.isFinite(value) || value <= 0) throw new Error(code);
  return value;
}

export function validateDairyProduct(input: { name: string; category: string; baseUnit: string; notes?: string | null }): Omit<DairyProduct, 'id' | 'farmId' | 'active'> {
  const name = input.name.trim();
  if (!name) throw new Error('dairy_product_name_required');
  if (!isDairyProductCategory(input.category)) throw new Error('dairy_product_category_invalid');
  if (!isDairyProductUnit(input.baseUnit)) throw new Error('dairy_product_unit_invalid');
  return { name, category: input.category, baseUnit: input.baseUnit, notes: input.notes?.trim() || null };
}

export function validateDairyBatch(input: { batchCode: string; milkInputs: DairyBatchMilkInput[]; ingredients: DairyBatchIngredient[]; outputs: DairyBatchOutput[] }) {
  const batchCode = input.batchCode.trim();
  if (!batchCode) throw new Error('dairy_batch_code_required');
  if (input.milkInputs.length === 0) throw new Error('dairy_batch_milk_input_required');
  if (input.outputs.length === 0) throw new Error('dairy_batch_output_required');
  if (input.milkInputs.some((item) => item.containsExcludedMilk)) throw new Error('dairy_batch_excluded_milk_prohibited');
  const milkInputs = input.milkInputs.map((item) => ({ ...item, liters: positive(item.liters, 'dairy_batch_milk_liters_invalid') }));
  const ingredients = input.ingredients.map((item) => {
    if (!item.name.trim()) throw new Error('dairy_batch_ingredient_name_required');
    return { ...item, name: item.name.trim(), quantity: positive(item.quantity, 'dairy_batch_ingredient_quantity_invalid') };
  });
  const lots = new Set<string>();
  const outputs = input.outputs.map((item) => {
    if (!item.productId?.trim()) throw new Error('dairy_batch_output_product_required');
    const lotCode = item.lotCode.trim();
    if (!lotCode || lots.has(lotCode)) throw new Error('dairy_batch_output_lot_invalid');
    lots.add(lotCode);
    return { ...item, lotCode, quantity: positive(item.quantity, 'dairy_batch_output_quantity_invalid') };
  });
  return { batchCode, milkInputs, ingredients, outputs };
}

export function calculateBatchYield(milkInputs: readonly DairyBatchMilkInput[], outputs: readonly DairyBatchOutput[]) {
  const milkLiters = milkInputs.reduce((total, item) => total + item.liters, 0);
  const units = new Set(outputs.map((item) => item.unit));
  if (milkLiters <= 0 || outputs.length === 0 || units.size !== 1) return { milkLiters, outputQuantity: null, outputUnit: null, yieldPer100Liters: null, status: 'insufficient_data' as const };
  const outputQuantity = outputs.reduce((total, item) => total + item.quantity, 0);
  return { milkLiters, outputQuantity, outputUnit: outputs[0].unit, yieldPer100Liters: Math.round(outputQuantity / milkLiters * 10_000) / 100, status: 'available' as const };
}

export function applyInventoryMovement(currentStock: number, movement: { type: 'production' | 'sale' | 'own_use' | 'sample' | 'loss' | 'discard' | 'adjustment_in' | 'adjustment_out' | 'return' | 'withdrawal'; quantity: number; allowNegative?: boolean; adjustmentReason?: string }) {
  positive(movement.quantity, 'dairy_inventory_quantity_invalid');
  const inbound = ['production', 'adjustment_in', 'return'].includes(movement.type);
  const stock = currentStock + (inbound ? movement.quantity : -movement.quantity);
  if (stock < 0 && !movement.allowNegative) throw new Error('dairy_inventory_insufficient_stock');
  if (stock < 0 && !movement.adjustmentReason?.trim()) throw new Error('dairy_inventory_adjustment_reason_required');
  return { stock, exceptionApplied: stock < 0 };
}
