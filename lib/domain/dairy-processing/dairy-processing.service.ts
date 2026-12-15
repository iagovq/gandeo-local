import { getCurrentUser } from '@/lib/auth/current-user';
import { assertCurrentUserCanEditFarmData, getFarmProductionSettings } from '@/lib/domain/farms/farm.service';
import { createClient } from '@/lib/supabase/server';
import { selectAllPages } from '@/lib/supabase/select-all-pages';
import { assertDairyFarm } from '../dairy-core/dairy-core.service';
import { validateDairyBatch, validateDairyProduct } from './dairy-processing.rules';
import type { DairyBatch, DairyBatchIngredient, DairyBatchMilkInput, DairyBatchOutput, DairyInventoryMovement, DairyMilkSource, DairyProcessingSnapshot, DairyProduct } from './dairy-processing.types';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
type Row = Record<string, unknown>;

export async function assertDairyProcessingEnabled(farmId: string, client?: SupabaseClient) {
  const supabase = await assertDairyFarm(farmId, client);
  const settings = await getFarmProductionSettings(farmId, 'dairy_cattle', supabase);
  if (!settings.dairyProcessingEnabled) throw new Error('dairy_processing_not_enabled');
  return supabase;
}

function mapProduct(row: Row): DairyProduct { return { id: String(row.id), farmId: String(row.farm_id), name: String(row.name), category: row.category as DairyProduct['category'], baseUnit: row.base_unit as DairyProduct['baseUnit'], active: Boolean(row.active), notes: row.notes ? String(row.notes) : null }; }
function mapMilkInput(row: Row): DairyBatchMilkInput { return { id: String(row.id), liters: Number(row.liters), sourceKind: row.source_kind as DairyBatchMilkInput['sourceKind'], tankId: row.tank_id ? String(row.tank_id) : null, deliveryId: row.delivery_id ? String(row.delivery_id) : null, productionRecordId: row.production_record_id ? String(row.production_record_id) : null, sourceReference: row.source_reference ? String(row.source_reference) : null, collectedAt: row.collected_at ? String(row.collected_at) : null, containsExcludedMilk: Boolean(row.contains_excluded_milk) }; }
function mapIngredient(row: Row): DairyBatchIngredient { return { id: String(row.id), name: String(row.ingredient_name), quantity: Number(row.quantity), unit: row.unit as DairyBatchIngredient['unit'], supplierLot: row.supplier_lot ? String(row.supplier_lot) : null }; }
function mapOutput(row: Row): DairyBatchOutput { return { id: String(row.id), productId: String(row.product_id), lotCode: String(row.lot_code), quantity: Number(row.quantity), unit: row.unit as DairyBatchOutput['unit'], destination: row.destination as DairyBatchOutput['destination'], bestBeforeDate: row.best_before_date ? String(row.best_before_date) : null }; }
function mapMovement(row: Row): DairyInventoryMovement { return { id: String(row.id), farmId: String(row.farm_id), productId: String(row.product_id), batchId: row.batch_id ? String(row.batch_id) : null, outputId: row.output_id ? String(row.output_id) : null, movementType: row.movement_type as DairyInventoryMovement['movementType'], quantity: Number(row.quantity), unit: row.unit as DairyInventoryMovement['unit'], occurredAt: String(row.occurred_at), destination: row.destination ? String(row.destination) : null, adjustmentReason: row.adjustment_reason ? String(row.adjustment_reason) : null, allowsNegativeStock: Boolean(row.allows_negative_stock) }; }
function mapMilkSource(row: Row): DairyMilkSource { return { id: String(row.id), recordDate: String(row.record_date), liters: Number(row.liters), scope: row.scope as DairyMilkSource['scope'], animalId: row.animal_id ? String(row.animal_id) : null }; }

export async function getDairyProducts(farmId: string, client?: SupabaseClient) { const supabase = await assertDairyProcessingEnabled(farmId, client); const rows = await selectAllPages<Row>((from, to) => supabase.from('dairy_products').select('*').eq('farm_id', farmId).order('name').range(from, to)); return rows.map(mapProduct); }
export async function getDairyBatches(farmId: string, client?: SupabaseClient) {
  const supabase = await assertDairyProcessingEnabled(farmId, client);
  const [batches, milkInputs, ingredients, outputs] = await Promise.all([
    selectAllPages<Row>((from, to) => supabase.from('dairy_batches').select('*').eq('farm_id', farmId).order('started_at', { ascending: false }).range(from, to)),
    selectAllPages<Row>((from, to) => supabase.from('dairy_batch_milk_inputs').select('*').eq('farm_id', farmId).range(from, to)),
    selectAllPages<Row>((from, to) => supabase.from('dairy_batch_ingredients').select('*').eq('farm_id', farmId).range(from, to)),
    selectAllPages<Row>((from, to) => supabase.from('dairy_batch_outputs').select('*').eq('farm_id', farmId).range(from, to)),
  ]);
  return batches.map((row): DairyBatch => ({ id: String(row.id), farmId: String(row.farm_id), productId: String(row.product_id), batchCode: String(row.batch_code), startedAt: String(row.started_at), completedAt: row.completed_at ? String(row.completed_at) : null, status: row.status as DairyBatch['status'], processNotes: row.process_notes ? String(row.process_notes) : null, withdrawalReason: row.withdrawal_reason ? String(row.withdrawal_reason) : null, milkInputs: milkInputs.filter((item) => item.batch_id === row.id).map(mapMilkInput), ingredients: ingredients.filter((item) => item.batch_id === row.id).map(mapIngredient), outputs: outputs.filter((item) => item.batch_id === row.id).map(mapOutput) }));
}
export async function getDairyInventoryMovements(farmId: string, client?: SupabaseClient) { const supabase = await assertDairyProcessingEnabled(farmId, client); const rows = await selectAllPages<Row>((from, to) => supabase.from('dairy_inventory_movements').select('*').eq('farm_id', farmId).order('occurred_at', { ascending: false }).range(from, to)); return rows.map(mapMovement); }
export async function getDairyMilkSources(farmId: string, client?: SupabaseClient) { const supabase = await assertDairyProcessingEnabled(farmId, client); const rows = await selectAllPages<Row>((from, to) => supabase.from('milk_production_records').select('id,record_date,liters,scope,animal_id').eq('farm_id', farmId).eq('status', 'confirmed').order('record_date', { ascending: false }).range(from, to)); return rows.map(mapMilkSource); }
export async function getDairyProcessingSnapshot(farmId: string, client?: SupabaseClient): Promise<DairyProcessingSnapshot> {
  const supabase = await assertDairyProcessingEnabled(farmId, client);
  const [products, batches, movements, milkSources] = await Promise.all([getDairyProducts(farmId, supabase), getDairyBatches(farmId, supabase), getDairyInventoryMovements(farmId, supabase), getDairyMilkSources(farmId, supabase)]);
  const stockByProduct: Record<string, number> = {};
  const stockByOutput: Record<string, number> = {};
  for (const movement of movements) {
    const inbound = ['production', 'adjustment_in', 'return'].includes(movement.movementType);
    const signedQuantity = inbound ? movement.quantity : -movement.quantity;
    stockByProduct[movement.productId] = (stockByProduct[movement.productId] ?? 0) + signedQuantity;
    if (movement.outputId) stockByOutput[movement.outputId] = (stockByOutput[movement.outputId] ?? 0) + signedQuantity;
  }
  return { products, batches, movements, milkSources, stockByProduct, stockByOutput };
}

async function writable(farmId: string) { await assertCurrentUserCanEditFarmData(farmId); const supabase = await assertDairyProcessingEnabled(farmId); const user = await getCurrentUser(); return { supabase, user }; }
export async function createDairyProduct(farmId: string, input: { name: string; category: string; baseUnit: string; notes?: string }) { const normalized = validateDairyProduct(input); const { supabase, user } = await writable(farmId); const { data, error } = await supabase.from('dairy_products').insert({ farm_id: farmId, name: normalized.name, category: normalized.category, base_unit: normalized.baseUnit, notes: normalized.notes, created_by: user.id, updated_by: user.id }).select('*').single(); if (error) throw new Error(error.message); return mapProduct(data as Row); }
export async function createDairyBatchDraft(farmId: string, input: { productId: string; batchCode: string; startedAt: string; processNotes?: string; milkInputs: DairyBatchMilkInput[]; ingredients: DairyBatchIngredient[]; outputs: DairyBatchOutput[] }) { const normalized = validateDairyBatch(input); const { supabase } = await writable(farmId); const { data, error } = await supabase.rpc('create_dairy_batch_draft', { target_farm_id: farmId, target_product_id: input.productId, batch_code_input: normalized.batchCode, started_at_input: input.startedAt, process_notes_input: input.processNotes?.trim() || null, milk_inputs_input: normalized.milkInputs, ingredients_input: normalized.ingredients, outputs_input: normalized.outputs }); if (error) throw new Error(error.message); return String(data); }
export async function completeDairyBatch(farmId: string, batchId: string) { const { supabase } = await writable(farmId); const { data, error } = await supabase.rpc('complete_dairy_batch', { target_farm_id: farmId, target_batch_id: batchId }); if (error) throw new Error(error.message); return String(data); }
export async function withdrawDairyBatch(farmId: string, batchId: string, reason: string) { const { supabase } = await writable(farmId); const { data, error } = await supabase.rpc('withdraw_dairy_batch', { target_farm_id: farmId, target_batch_id: batchId, withdrawal_reason_input: reason }); if (error) throw new Error(error.message); return String(data); }
export async function createDairyInventoryMovement(farmId: string, input: { productId?: string; batchId?: string; outputId: string; type: DairyInventoryMovement['movementType']; quantity: number; unit: DairyInventoryMovement['unit']; occurredAt: string; destination?: string; allowNegative?: boolean; adjustmentReason?: string }) { const { supabase } = await writable(farmId); const { data, error } = await supabase.rpc('create_dairy_inventory_movement', { target_farm_id: farmId, target_product_id: input.productId || null, movement_type_input: input.type, quantity_input: input.quantity, unit_input: input.unit, occurred_at_input: input.occurredAt, destination_input: input.destination?.trim() || null, adjustment_reason_input: input.adjustmentReason?.trim() || null, allows_negative_stock_input: input.allowNegative === true, target_batch_id: input.batchId || null, target_output_id: input.outputId }); if (error) throw new Error(error.message); return String(data); }
