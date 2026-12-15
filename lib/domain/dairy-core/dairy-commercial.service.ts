import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import { createClient } from '@/lib/supabase/server';
import { selectAllPages } from '@/lib/supabase/select-all-pages';

import { calculateDairySettlement } from './dairy-core.rules';
import { assertDairyFarm, getDairyTanks } from './dairy-core.service';
import type { DairyCommercialSnapshot, InhibitorStatus, MilkContract, MilkDelivery, MilkSettlement, MilkSettlementLineType } from './dairy-core.types';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
type Row = Record<string, unknown>;

function mapDelivery(row: Row, tankIds: string[] = []): MilkDelivery {
  return { id: String(row.id), farmId: String(row.farm_id), collectedAt: String(row.collected_at), liters: Number(row.liters), buyerContactId: row.buyer_contact_id ? String(row.buyer_contact_id) : null, tankIds, receiptNumber: row.receipt_number ? String(row.receipt_number) : null, temperatureC: row.temperature_c == null ? null : Number(row.temperature_c), operatorName: row.operator_name ? String(row.operator_name) : null, tankerIdentifier: row.tanker_identifier ? String(row.tanker_identifier) : null, visualInspection: row.visual_inspection ? String(row.visual_inspection) : null, cleaningRecord: row.cleaning_record ? String(row.cleaning_record) : null, sampleTaken: row.sample_taken == null ? null : Boolean(row.sample_taken), samplerReference: row.sampler_reference ? String(row.sampler_reference) : null, inhibitorsStatus: row.onsite_inhibitors_status as InhibitorStatus, rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null, status: row.status as MilkDelivery['status'] };
}

function mapSettlement(row: Row): MilkSettlement {
  return { id: String(row.id), farmId: String(row.farm_id), buyerContactId: row.buyer_contact_id ? String(row.buyer_contact_id) : null, periodStart: String(row.period_start), periodEnd: String(row.period_end), settledLiters: Number(row.settled_liters), totalAmount: Number(row.total_amount), effectivePricePerLiter: Number(row.effective_price_per_liter), transactionId: row.transaction_id ? String(row.transaction_id) : null, status: row.status as MilkSettlement['status'] };
}

function mapContract(row: Row): MilkContract {
  const versions = Array.isArray(row.milk_contract_versions) ? row.milk_contract_versions as Row[] : [];
  const version = versions[0];
  return { id: String(row.id), farmId: String(row.farm_id), buyerContactId: row.buyer_contact_id ? String(row.buyer_contact_id) : null, status: row.status as MilkContract['status'], validFrom: version?.valid_from ? String(version.valid_from) : null, validTo: version?.valid_to ? String(version.valid_to) : null, priceType: version?.price_type ? version.price_type as MilkContract['priceType'] : null };
}

export async function getMilkDeliveries(farmId: string, client?: SupabaseClient) {
  const supabase = await assertDairyFarm(farmId, client);
  const [rows, tankLinks] = await Promise.all([
    selectAllPages<Row>((from, to) => supabase.from('milk_deliveries').select('*').eq('farm_id', farmId).order('collected_at', { ascending: false }).range(from, to)),
    selectAllPages<Row>((from, to) => supabase.from('milk_delivery_tanks').select('delivery_id,tank_id').eq('farm_id', farmId).range(from, to)),
  ]);
  return rows.map((row) => mapDelivery(row, tankLinks.filter((link) => link.delivery_id === row.id).map((link) => String(link.tank_id))));
}

export async function getMilkSettlements(farmId: string, client?: SupabaseClient) {
  const supabase = await assertDairyFarm(farmId, client);
  const rows = await selectAllPages<Row>((from, to) => supabase.from('milk_settlements').select('*').eq('farm_id', farmId).order('period_end', { ascending: false }).range(from, to));
  return rows.map(mapSettlement);
}

export async function getMilkContracts(farmId: string, client?: SupabaseClient) {
  const supabase = await assertDairyFarm(farmId, client);
  const rows = await selectAllPages<Row>((from, to) => supabase.from('milk_contracts').select('*,milk_contract_versions(valid_from,valid_to,price_type,status)').eq('farm_id', farmId).order('updated_at', { ascending: false }).range(from, to));
  return rows.map(mapContract);
}

export async function getDairyCommercialSnapshot(farmId: string, client?: SupabaseClient): Promise<DairyCommercialSnapshot> {
  const supabase = await assertDairyFarm(farmId, client);
  const [tanks, deliveries, settlements, contracts] = await Promise.all([getDairyTanks(farmId, supabase), getMilkDeliveries(farmId, supabase), getMilkSettlements(farmId, supabase), getMilkContracts(farmId, supabase)]);
  const nextContractExpiry = contracts.filter((contract) => contract.status === 'active' && contract.validTo).map((contract) => contract.validTo!).sort()[0] ?? null;
  return { tanks, deliveries, settlements, contracts, nextContractExpiry };
}

async function writableContext(farmId: string) {
  await assertCurrentUserCanEditFarmData(farmId);
  const supabase = await assertDairyFarm(farmId);
  return { supabase };
}

export async function createMilkDelivery(farmId: string, input: { collectedAt: string; liters: number; tankIds: string[]; buyerContactId?: string; receiptNumber?: string; temperatureC?: number; operatorName?: string; tankerIdentifier?: string; visualInspection?: string; cleaningRecord?: string; sampleTaken?: boolean; samplerReference?: string; inhibitorsStatus?: string; status?: MilkDelivery['status'] }) {
  if (Number.isNaN(Date.parse(input.collectedAt))) throw new Error('milk_delivery_date_invalid');
  if (!Number.isFinite(input.liters) || input.liters <= 0) throw new Error('milk_delivery_liters_invalid');
  if (input.tankIds.length === 0) throw new Error('milk_delivery_tank_required');
  const { supabase } = await writableContext(farmId);
  const { data, error } = await supabase.rpc('create_milk_delivery_with_tanks', { target_farm_id: farmId, delivery_input: { collectedAt: input.collectedAt, liters: input.liters, buyerContactId: input.buyerContactId || null, operatorName: input.operatorName?.trim() || null, tankerIdentifier: input.tankerIdentifier?.trim() || null, receiptNumber: input.receiptNumber?.trim() || null, temperatureC: input.temperatureC ?? null, visualInspection: input.visualInspection?.trim() || null, cleaningRecord: input.cleaningRecord?.trim() || null, sampleTaken: input.sampleTaken ?? null, samplerReference: input.samplerReference?.trim() || null, inhibitorsStatus: input.inhibitorsStatus ?? 'not_tested', status: input.status ?? 'collected' }, target_tank_ids: input.tankIds });
  if (error) throw new Error(error.message);
  return String(data);
}

export async function transitionMilkDelivery(farmId: string, input: { deliveryId: string; status: 'collected' | 'rejected' | 'cancelled'; reason?: string }) {
  const { supabase } = await writableContext(farmId);
  const { error } = await supabase.rpc('transition_milk_delivery', {
    target_farm_id: farmId,
    target_delivery_id: input.deliveryId,
    target_status: input.status,
    transition_reason: input.reason?.trim() || null,
  });
  if (error) throw new Error(error.message);
}

export async function createMilkSettlement(farmId: string, input: { buyerContactId?: string; periodStart: string; periodEnd: string; settledLiters: number; baseAmount: number; taxAmount: number; withholdingAmount: number; totalAmount: number; lines: Array<{ type: MilkSettlementLineType; description: string; amount: number }> }) {
  const reconciliation = calculateDairySettlement(input);
  if (!reconciliation.reconciled) throw new Error('milk_settlement_lines_mismatch');
  const { supabase } = await writableContext(farmId);
  const { data, error } = await supabase.rpc('create_milk_settlement_with_lines', { target_farm_id: farmId, buyer_contact_id_input: input.buyerContactId || null, period_start_input: input.periodStart, period_end_input: input.periodEnd, settled_liters_input: input.settledLiters, base_amount_input: input.baseAmount, tax_amount_input: input.taxAmount, withholding_amount_input: input.withholdingAmount, total_amount_input: input.totalAmount, settlement_lines_input: input.lines });
  if (error) throw new Error(error.message);
  return String(data);
}

export async function createMilkContract(farmId: string, input: { buyerContactId?: string; validFrom: string; validTo?: string; priceType: 'fixed' | 'variable' | 'mixed'; contractedLiters?: number; priceFormula?: string }) {
  const { supabase } = await writableContext(farmId);
  const { data, error } = await supabase.rpc('create_milk_contract_with_version', { target_farm_id: farmId, buyer_contact_id_input: input.buyerContactId || null, valid_from_input: input.validFrom, valid_to_input: input.validTo || null, price_type_input: input.priceType, contracted_liters_input: input.contractedLiters ?? null, price_formula_input: input.priceFormula?.trim() || null });
  if (error) throw new Error(error.message);
  return String(data);
}

export async function transitionMilkContract(farmId: string, input: { contractId: string; status: 'terminated' | 'cancelled'; reason: string }) {
  const { supabase } = await writableContext(farmId);
  const { error } = await supabase.rpc('transition_milk_contract', {
    target_farm_id: farmId,
    target_contract_id: input.contractId,
    target_status: input.status,
    transition_reason: input.reason.trim(),
  });
  if (error) throw new Error(error.message);
}

export async function createSettlementTransactionDraft(farmId: string, settlementId: string) {
  const { supabase } = await writableContext(farmId);
  const { data, error } = await supabase.rpc('create_transaction_draft_from_milk_settlement', { target_farm_id: farmId, target_settlement_id: settlementId });
  if (error) throw new Error(error.message);
  return String(data);
}
