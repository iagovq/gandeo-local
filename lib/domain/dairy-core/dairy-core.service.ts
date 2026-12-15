import { getCurrentUser } from '@/lib/auth/current-user';
import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import { createClient } from '@/lib/supabase/server';
import { selectAllPages } from '@/lib/supabase/select-all-pages';

import {
  aggregateMilkProduction,
  validateDairyLactation,
  validateMilkProductionRecord,
  validateMilkSample,
} from './dairy-core.rules';
import type {
  DairyLactation,
  DairyOperationsSnapshot,
  DairyAnimalSnapshot,
  DairyTank,
  MilkExclusionPeriod,
  MilkProductionRecord,
  MilkSample,
  MilkShift,
  MilkRecordScope,
  MilkSampleContext,
  InhibitorStatus,
  TypedMilkSampleResult,
} from './dairy-core.types';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
type Row = Record<string, unknown>;

export async function assertDairyFarm(farmId: string, client?: SupabaseClient) {
  const supabase = client ?? await createClient();
  const { data, error } = await supabase.from('farms').select('farm_type').eq('id', farmId).maybeSingle();
  if (error) throw new Error(error.message);
  if (data?.farm_type !== 'dairy_cattle') throw new Error('dairy_farm_required');
  return supabase;
}

function mapTank(row: Row): DairyTank {
  return { id: String(row.id), farmId: String(row.farm_id), name: String(row.name), identifier: row.identifier ? String(row.identifier) : null, capacityLiters: Number(row.capacity_liters), status: row.status as DairyTank['status'], targetTemperatureC: row.target_temperature_c == null ? null : Number(row.target_temperature_c) };
}

function mapLactation(row: Row): DairyLactation {
  return { id: String(row.id), farmId: String(row.farm_id), animalId: String(row.animal_id), lactationNumber: Number(row.lactation_number), startDate: String(row.start_date), dryDate: row.dry_date ? String(row.dry_date) : null, closedDate: row.closed_date ? String(row.closed_date) : null, status: row.status as DairyLactation['status'], notes: row.notes ? String(row.notes) : null };
}

function mapProduction(row: Row): MilkProductionRecord {
  return { id: String(row.id), farmId: String(row.farm_id), recordDate: String(row.record_date), shift: row.shift as MilkShift, liters: Number(row.liters), scope: row.scope as MilkRecordScope, tankId: row.tank_id ? String(row.tank_id) : null, animalId: row.animal_id ? String(row.animal_id) : null, lactationId: row.lactation_id ? String(row.lactation_id) : null, source: row.source as MilkProductionRecord['source'], status: row.status as MilkProductionRecord['status'] };
}

function mapSample(row: Row): MilkSample {
  return { id: String(row.id), farmId: String(row.farm_id), context: row.context as MilkSampleContext, sampledAt: String(row.sampled_at), sampleCode: row.sample_code ? String(row.sample_code) : null, laboratory: row.laboratory ? String(row.laboratory) : null, animalId: row.animal_id ? String(row.animal_id) : null, tankId: row.tank_id ? String(row.tank_id) : null, deliveryId: row.delivery_id ? String(row.delivery_id) : null, fatPercent: row.fat_percent == null ? null : Number(row.fat_percent), proteinPercent: row.protein_percent == null ? null : Number(row.protein_percent), lactosePercent: row.lactose_percent == null ? null : Number(row.lactose_percent), solidsNonFatPercent: row.solids_non_fat_percent == null ? null : Number(row.solids_non_fat_percent), caseinPercent: row.casein_percent == null ? null : Number(row.casein_percent), ureaMgDl: row.urea_mg_dl == null ? null : Number(row.urea_mg_dl), ph: row.ph == null ? null : Number(row.ph), bhbMmolL: row.bhb_mmol_l == null ? null : Number(row.bhb_mmol_l), somaticCellsPerMl: row.somatic_cells_per_ml == null ? null : Number(row.somatic_cells_per_ml), bacteriaCfuPerMl: row.bacteria_cfu_per_ml == null ? null : Number(row.bacteria_cfu_per_ml), freezingPointC: row.freezing_point_c == null ? null : Number(row.freezing_point_c), inhibitorsStatus: row.inhibitors_status as InhibitorStatus, otherResults: (row.other_results ?? []) as TypedMilkSampleResult[], status: row.status as MilkSample['status'] };
}

function mapExclusion(row: Row): MilkExclusionPeriod {
  return { id: String(row.id), farmId: String(row.farm_id), animalId: String(row.animal_id), startsAt: String(row.starts_at), expectedEndsAt: row.expected_ends_at ? String(row.expected_ends_at) : null, actualEndsAt: row.actual_ends_at ? String(row.actual_ends_at) : null, origin: row.origin as MilkExclusionPeriod['origin'], reason: String(row.reason), destination: row.destination as MilkExclusionPeriod['destination'], status: row.status as MilkExclusionPeriod['status'] };
}

export async function getDairyTanks(farmId: string, client?: SupabaseClient) {
  const supabase = await assertDairyFarm(farmId, client);
  const rows = await selectAllPages<Row>((from, to) => supabase.from('dairy_tanks').select('*').eq('farm_id', farmId).order('name').range(from, to));
  return rows.map(mapTank);
}

export async function getDairyLactations(farmId: string, client?: SupabaseClient) {
  const supabase = await assertDairyFarm(farmId, client);
  const rows = await selectAllPages<Row>((from, to) => supabase.from('dairy_lactations').select('*').eq('farm_id', farmId).order('start_date', { ascending: false }).range(from, to));
  return rows.map(mapLactation);
}

export async function getMilkProductionRecords(farmId: string, client?: SupabaseClient) {
  const supabase = await assertDairyFarm(farmId, client);
  const rows = await selectAllPages<Row>((from, to) => supabase.from('milk_production_records').select('*').eq('farm_id', farmId).order('record_date', { ascending: false }).range(from, to));
  return rows.map(mapProduction);
}

export async function getMilkSamples(farmId: string, client?: SupabaseClient) {
  const supabase = await assertDairyFarm(farmId, client);
  const rows = await selectAllPages<Row>((from, to) => supabase.from('milk_samples').select('*').eq('farm_id', farmId).order('sampled_at', { ascending: false }).range(from, to));
  return rows.map(mapSample);
}

export async function getMilkExclusionPeriods(farmId: string, client?: SupabaseClient) {
  const supabase = await assertDairyFarm(farmId, client);
  const rows = await selectAllPages<Row>((from, to) => supabase.from('milk_exclusion_periods').select('*').eq('farm_id', farmId).order('starts_at', { ascending: false }).range(from, to));
  return rows.map(mapExclusion);
}

export async function getDairyOperationsSnapshot(farmId: string, client?: SupabaseClient): Promise<DairyOperationsSnapshot> {
  const supabase = await assertDairyFarm(farmId, client);
  const [tanks, lactations, production, samples, exclusions] = await Promise.all([
    getDairyTanks(farmId, supabase), getDairyLactations(farmId, supabase),
    getMilkProductionRecords(farmId, supabase), getMilkSamples(farmId, supabase),
    getMilkExclusionPeriods(farmId, supabase),
  ]);
  const activeProduction = production.filter((record) => record.status === 'confirmed');
  return { tanks, lactations, production, samples, exclusions, summary: { production: aggregateMilkProduction(activeProduction), cowsInMilk: lactations.filter((item) => item.status === 'active').length, activeExclusions: exclusions.filter((item) => item.status === 'active').length, latestSample: samples.find((item) => item.status === 'confirmed') ?? null } };
}

export async function getDairyAnimalSnapshot(
  farmId: string,
  animalId: string,
): Promise<DairyAnimalSnapshot> {
  const supabase = await assertDairyFarm(farmId);
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - 30);
  const [lactation, production, exclusions] = await Promise.all([
    supabase.from('dairy_lactations').select('lactation_number,start_date').eq('farm_id', farmId).eq('animal_id', animalId).eq('status', 'active').maybeSingle(),
    supabase.from('milk_production_records').select('liters').eq('farm_id', farmId).eq('animal_id', animalId).eq('status', 'confirmed').gte('record_date', since.toISOString().slice(0, 10)),
    supabase.from('milk_exclusion_periods').select('id', { count: 'exact', head: true }).eq('farm_id', farmId).eq('animal_id', animalId).eq('status', 'active'),
  ]);
  if (lactation.error) throw new Error(lactation.error.message);
  if (production.error) throw new Error(production.error.message);
  if (exclusions.error) throw new Error(exclusions.error.message);
  return {
    activeLactation: lactation.data ? {
      lactationNumber: Number(lactation.data.lactation_number),
      startDate: String(lactation.data.start_date),
    } : null,
    productionLiters30Days: (production.data ?? []).reduce(
      (total, row) => total + Number(row.liters ?? 0),
      0,
    ),
    activeExclusions: exclusions.count ?? 0,
  };
}

async function writableDairyContext(farmId: string) {
  await assertCurrentUserCanEditFarmData(farmId);
  const supabase = await assertDairyFarm(farmId);
  const user = await getCurrentUser();
  return { supabase, user };
}

export async function createDairyTank(farmId: string, input: { name: string; identifier?: string; capacityLiters: number; targetTemperatureC?: number }) {
  const name = input.name.trim();
  if (!name) throw new Error('dairy_tank_name_required');
  if (!Number.isFinite(input.capacityLiters) || input.capacityLiters <= 0) throw new Error('dairy_tank_capacity_invalid');
  const { supabase, user } = await writableDairyContext(farmId);
  const { data, error } = await supabase.from('dairy_tanks').insert({ farm_id: farmId, name, identifier: input.identifier?.trim() || null, capacity_liters: input.capacityLiters, target_temperature_c: input.targetTemperatureC ?? null, created_by: user.id, updated_by: user.id }).select('*').single();
  if (error) throw new Error(error.message);
  return mapTank(data as Row);
}

export async function archiveDairyTank(farmId: string, tankId: string) {
  const { supabase } = await writableDairyContext(farmId);
  const { error } = await supabase.rpc('archive_dairy_tank', {
    target_farm_id: farmId,
    target_tank_id: tankId,
  });
  if (error) throw new Error(error.message);
}

export async function createDairyLactation(farmId: string, input: { animalId: string; lactationNumber: number; startDate: string; notes?: string }) {
  const { supabase, user } = await writableDairyContext(farmId);
  const { data: animal, error: animalError } = await supabase.from('animals').select('sex').eq('farm_id', farmId).eq('id', input.animalId).single();
  if (animalError) throw new Error('animal_not_found');
  const normalized = validateDairyLactation({ animalSex: animal.sex, lactationNumber: input.lactationNumber, startDate: input.startDate });
  const { data, error } = await supabase.from('dairy_lactations').insert({ farm_id: farmId, animal_id: input.animalId, lactation_number: normalized.lactationNumber, start_date: normalized.startDate, notes: input.notes?.trim() || null, source: 'manual', status: 'active', created_by: user.id, updated_by: user.id }).select('*').single();
  if (error) throw new Error(error.code === '23505' ? 'dairy_lactation_already_open' : error.message);
  return mapLactation(data as Row);
}

export async function createMilkProductionRecord(farmId: string, input: { scope: string; liters: number; recordDate: string; shift: string; tankId?: string; animalId?: string; lactationId?: string; confirm?: boolean }) {
  const { supabase, user } = await writableDairyContext(farmId);
  let lactation = null;
  if (input.lactationId) {
    const result = await supabase.from('dairy_lactations').select('id,animal_id,start_date,closed_date').eq('farm_id', farmId).eq('id', input.lactationId).single();
    if (result.error) throw new Error('milk_record_lactation_required');
    lactation = { id: result.data.id, animalId: result.data.animal_id, startDate: result.data.start_date, closedDate: result.data.closed_date };
  }
  const normalized = validateMilkProductionRecord({ scope: input.scope, liters: input.liters, recordDate: input.recordDate, shift: input.shift, tankId: input.tankId, animalId: input.animalId, lactation });
  const confirmed = input.confirm === true;
  const { data, error } = await supabase.from('milk_production_records').insert({ farm_id: farmId, record_date: normalized.recordDate, shift: normalized.shift, liters: normalized.liters, scope: normalized.scope, tank_id: normalized.tankId, animal_id: normalized.animalId, lactation_id: normalized.lactationId, source: 'manual', status: confirmed ? 'confirmed' : 'draft', created_by: user.id, updated_by: user.id, confirmed_by: confirmed ? user.id : null, confirmed_at: confirmed ? new Date().toISOString() : null }).select('*').single();
  if (error) throw new Error(error.message);
  return mapProduction(data as Row);
}

export async function createMilkSample(farmId: string, input: { context: string; sampledAt: string; sampleCode?: string; laboratory?: string; tankId?: string; animalId?: string; deliveryId?: string; fatPercent?: number; proteinPercent?: number; lactosePercent?: number; solidsNonFatPercent?: number; caseinPercent?: number; ureaMgDl?: number; ph?: number; bhbMmolL?: number; somaticCellsPerMl?: number; bacteriaCfuPerMl?: number; freezingPointC?: number; inhibitorsStatus?: string; otherResults?: TypedMilkSampleResult[]; confirm?: boolean }) {
  const normalized = validateMilkSample(input);
  const { supabase, user } = await writableDairyContext(farmId);
  const confirmed = input.confirm === true;
  const { data, error } = await supabase.from('milk_samples').insert({ farm_id: farmId, context: normalized.context, sampled_at: normalized.sampledAt, sample_code: input.sampleCode?.trim() || null, laboratory: input.laboratory?.trim() || null, tank_id: input.tankId || null, animal_id: input.animalId || null, delivery_id: input.deliveryId || null, fat_percent: input.fatPercent ?? null, protein_percent: input.proteinPercent ?? null, lactose_percent: input.lactosePercent ?? null, solids_non_fat_percent: input.solidsNonFatPercent ?? null, casein_percent: input.caseinPercent ?? null, urea_mg_dl: input.ureaMgDl ?? null, ph: input.ph ?? null, bhb_mmol_l: input.bhbMmolL ?? null, somatic_cells_per_ml: input.somaticCellsPerMl ?? null, bacteria_cfu_per_ml: input.bacteriaCfuPerMl ?? null, freezing_point_c: input.freezingPointC ?? null, inhibitors_status: normalized.inhibitorsStatus, other_results: normalized.otherResults, status: confirmed ? 'confirmed' : 'draft', created_by: user.id, updated_by: user.id, confirmed_by: confirmed ? user.id : null, confirmed_at: confirmed ? new Date().toISOString() : null }).select('*').single();
  if (error) throw new Error(error.message);
  return mapSample(data as Row);
}

export async function createManualMilkExclusion(farmId: string, input: { animalId: string; startsAt: string; expectedEndsAt?: string; reason: string; destination: MilkExclusionPeriod['destination'] }) {
  if (!input.reason.trim()) throw new Error('milk_exclusion_reason_required');
  if (Number.isNaN(Date.parse(input.startsAt)) || (input.expectedEndsAt && Date.parse(input.expectedEndsAt) < Date.parse(input.startsAt))) throw new Error('milk_exclusion_dates_invalid');
  const { supabase, user } = await writableDairyContext(farmId);
  const { data, error } = await supabase.from('milk_exclusion_periods').insert({ farm_id: farmId, animal_id: input.animalId, starts_at: input.startsAt, expected_ends_at: input.expectedEndsAt || null, origin: 'manual', reason: input.reason.trim(), destination: input.destination, status: 'active', created_by: user.id, updated_by: user.id }).select('*').single();
  if (error) throw new Error(error.message);
  return mapExclusion(data as Row);
}

export async function transitionDairyLactation(farmId: string, input: { lactationId: string; status: 'dry' | 'closed' | 'cancelled'; date: string; reason?: string }) {
  const { supabase } = await writableDairyContext(farmId);
  const { error } = await supabase.rpc('transition_dairy_lactation', {
    target_farm_id: farmId,
    target_lactation_id: input.lactationId,
    target_status: input.status,
    transition_date: input.date,
    transition_reason: input.reason?.trim() || null,
  });
  if (error) throw new Error(error.message);
}

export async function completeMilkExclusion(farmId: string, input: { exclusionId: string; actualEndsAt: string }) {
  const { supabase } = await writableDairyContext(farmId);
  if (Number.isNaN(Date.parse(input.actualEndsAt))) throw new Error('milk_exclusion_end_invalid');
  const { error } = await supabase.rpc('complete_milk_exclusion', {
    target_farm_id: farmId,
    target_exclusion_id: input.exclusionId,
    actual_end_at: input.actualEndsAt,
  });
  if (error) throw new Error(error.message);
}

export async function transitionDairyRecord(farmId: string, input: { recordType: 'production' | 'sample'; recordId: string; status: 'confirmed' | 'cancelled'; reason?: string }) {
  const { supabase } = await writableDairyContext(farmId);
  const { error } = await supabase.rpc('transition_dairy_record', {
    target_farm_id: farmId,
    target_record_type: input.recordType,
    target_record_id: input.recordId,
    target_status: input.status,
    transition_reason: input.reason?.trim() || null,
  });
  if (error) throw new Error(error.message);
}
