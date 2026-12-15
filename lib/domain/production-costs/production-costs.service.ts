import 'server-only';

import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { createClient } from '@/lib/supabase/server';

import {
  aggregateAutomaticProductionCosts,
  calculateProductionCostMetrics,
  isProductionCostCategory,
  isProductionCostDataQuality,
  normalizeProductionCostAmount,
  normalizeProductionCostDate,
  normalizeProductionCostDecimal,
  normalizeProductionCostInteger,
  normalizeProductionCostYear,
} from './production-costs.rules.ts';
import type {
  ProductionCostComparisonLine,
  ProductionCostDataQuality,
  ProductionCostEntry,
  ProductionCostProfile,
  ProductionCostSnapshot,
} from './production-costs.types.ts';

type ProfileRow = {
  id: string;
  farm_id: string;
  period_year: number;
  owner_count: number | null;
  worker_count: number | null;
  usable_agricultural_area_ha: string | number | null;
  investment_amount_cents: string | number | null;
  production_animals: number | null;
  production_lots: number | null;
  live_weight_kg: string | number | null;
  carcass_weight_kg: string | number | null;
  input_quality: ProductionCostDataQuality;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type EntryRow = {
  id: string;
  farm_id: string;
  period_year: number;
  category: ProductionCostEntry['category'];
  description: string;
  amount_cents: string | number;
  data_quality: ProductionCostDataQuality;
  entry_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type TransactionRow = {
  category: string;
  total_amount: string | number;
  status: string;
  type: string;
  date: string | null;
  created_at: string;
};

function mapProfile(row: ProfileRow | null): ProductionCostProfile | null {
  if (!row) return null;

  return {
    id: row.id,
    farmId: row.farm_id,
    periodYear: Number(row.period_year),
    ownerCount: row.owner_count,
    workerCount: row.worker_count,
    usableAgriculturalAreaHa: row.usable_agricultural_area_ha == null ? null : Number(row.usable_agricultural_area_ha),
    investmentAmountCents: row.investment_amount_cents == null ? null : Number(row.investment_amount_cents),
    productionAnimals: row.production_animals,
    productionLots: row.production_lots,
    liveWeightKg: row.live_weight_kg == null ? null : Number(row.live_weight_kg),
    carcassWeightKg: row.carcass_weight_kg == null ? null : Number(row.carcass_weight_kg),
    inputQuality: row.input_quality,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEntry(row: EntryRow): ProductionCostEntry {
  return {
    id: row.id,
    farmId: row.farm_id,
    periodYear: Number(row.period_year),
    category: row.category,
    description: row.description,
    amountCents: Number(row.amount_cents),
    dataQuality: row.data_quality,
    entryDate: row.entry_date,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toCents(value: string | number) {
  return Math.round(Number(value) * 100);
}

function periodBounds(periodYear: number) {
  return {
    from: `${periodYear}-01-01`,
    to: `${periodYear}-12-31`,
  };
}

async function getAutomaticCosts(farmId: string, periodYear: number) {
  const supabase = await createClient();
  const { from, to } = periodBounds(periodYear);
  const { data, error } = await supabase
    .from('transactions')
    .select('category,total_amount,status,type,date,created_at')
    .eq('farm_id', farmId)
    .eq('status', 'confirmed')
    .eq('type', 'expense');

  if (error) throw new Error(error.message);

  const transactions = ((data ?? []) as TransactionRow[]).filter((transaction) => {
    const date = transaction.date ?? transaction.created_at.slice(0, 10);
    return date >= from && date <= to;
  });

  return aggregateAutomaticProductionCosts(
    transactions.map((transaction) => ({
      category: transaction.category,
      amountCents: toCents(transaction.total_amount),
    })),
  );
}

export async function getProductionCostSnapshotForFarm(farmId: string, periodYearInput: string | number) {
  const periodYear = normalizeProductionCostYear(periodYearInput);
  const supabase = await createClient();
  const [profileResult, entriesResult, automaticCosts] = await Promise.all([
    supabase
      .from('production_cost_profiles')
      .select('*')
      .eq('farm_id', farmId)
      .eq('period_year', periodYear)
      .maybeSingle(),
    supabase
      .from('production_cost_entries')
      .select('*')
      .eq('farm_id', farmId)
      .eq('period_year', periodYear)
      .order('entry_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false }),
    getAutomaticCosts(farmId, periodYear),
  ]);

  if (profileResult.error) throw new Error(profileResult.error.message);
  if (entriesResult.error) throw new Error(entriesResult.error.message);

  const profile = mapProfile(profileResult.data as ProfileRow | null);
  const entries = ((entriesResult.data ?? []) as EntryRow[]).map(mapEntry);

  return {
    profile,
    entries,
    automaticCosts,
    metrics: calculateProductionCostMetrics({ profile, entries, automaticCosts }),
  } satisfies ProductionCostSnapshot;
}

export async function getProductionCostComparisonForFarms(
  farms: Array<{ id: string; name: string }>,
  periodYearInput: string | number,
) {
  const periodYear = normalizeProductionCostYear(periodYearInput);
  const snapshots = await Promise.all(
    farms.map(async (farm) => ({ farm, snapshot: await getProductionCostSnapshotForFarm(farm.id, periodYear) })),
  );

  return snapshots.map(({ farm, snapshot }): ProductionCostComparisonLine => ({
    farmId: farm.id,
    farmName: farm.name,
    totalCostCents: snapshot.metrics.totalCostCents,
    costPerAnimalCents: snapshot.metrics.costPerAnimalCents,
    costPerLiveKgCents: snapshot.metrics.costPerLiveKgCents,
    costPerCarcassKgCents: snapshot.metrics.costPerCarcassKgCents,
    minimumLivePriceCents: snapshot.metrics.minimumLivePriceCents,
    quality: snapshot.metrics.quality,
  }));
}

export async function upsertProductionCostProfile(input: {
  farmId: string;
  periodYear: string | number;
  ownerCount?: string | number | null;
  workerCount?: string | number | null;
  usableAgriculturalAreaHa?: string | number | null;
  investmentAmount?: string | number | null;
  productionAnimals?: string | number | null;
  productionLots?: string | number | null;
  liveWeightKg?: string | number | null;
  carcassWeightKg?: string | number | null;
  inputQuality?: string | null;
  notes?: string | null;
}) {
  const periodYear = normalizeProductionCostYear(input.periodYear);
  const inputQuality = input.inputQuality ?? 'incomplete';
  if (!isProductionCostDataQuality(inputQuality)) throw new Error('production_cost_quality_invalid');

  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!authData.user) throw new Error('Authentication required');

  const payload = {
    farm_id: input.farmId,
    period_year: periodYear,
    owner_count: normalizeProductionCostInteger(input.ownerCount, 'owner_count'),
    worker_count: normalizeProductionCostInteger(input.workerCount, 'worker_count'),
    usable_agricultural_area_ha: normalizeProductionCostDecimal(input.usableAgriculturalAreaHa, 'area'),
    investment_amount_cents: input.investmentAmount == null || String(input.investmentAmount).trim() === ''
      ? null
      : normalizeProductionCostAmount(input.investmentAmount),
    production_animals: normalizeProductionCostInteger(input.productionAnimals, 'production_animals'),
    production_lots: normalizeProductionCostInteger(input.productionLots, 'production_lots'),
    live_weight_kg: normalizeProductionCostDecimal(input.liveWeightKg, 'live_weight'),
    carcass_weight_kg: normalizeProductionCostDecimal(input.carcassWeightKg, 'carcass_weight'),
    input_quality: inputQuality,
    notes: input.notes?.trim().slice(0, 2000) || null,
    updated_by: authData.user.id,
  };

  const { data, error } = await supabase
    .from('production_cost_profiles')
    .upsert({ ...payload, created_by: authData.user.id }, { onConflict: 'farm_id,period_year' })
    .select('*')
    .single();

  if (error) throw new Error(error.message);

  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: authData.user.id,
    action: 'production_cost_profile.saved',
    entityType: 'production_cost_profile',
    entityId: String((data as ProfileRow).id),
    metadata: { periodYear, inputQuality },
  });

  return mapProfile(data as ProfileRow);
}

export async function createProductionCostEntry(input: {
  farmId: string;
  periodYear: string | number;
  category: string;
  description: string;
  amount: string | number;
  dataQuality?: string | null;
  entryDate?: string | null;
  notes?: string | null;
}) {
  const periodYear = normalizeProductionCostYear(input.periodYear);
  if (!isProductionCostCategory(input.category)) throw new Error('production_cost_category_invalid');
  const description = input.description.trim().slice(0, 180);
  if (!description) throw new Error('production_cost_description_required');
  const dataQuality = input.dataQuality ?? 'estimated';
  if (!isProductionCostDataQuality(dataQuality)) throw new Error('production_cost_quality_invalid');

  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!authData.user) throw new Error('Authentication required');

  const { data, error } = await supabase
    .from('production_cost_entries')
    .insert({
      farm_id: input.farmId,
      period_year: periodYear,
      category: input.category,
      description,
      amount_cents: normalizeProductionCostAmount(input.amount),
      data_quality: dataQuality,
      entry_date: normalizeProductionCostDate(input.entryDate),
      notes: input.notes?.trim().slice(0, 2000) || null,
      created_by: authData.user.id,
      updated_by: authData.user.id,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);

  const entry = mapEntry(data as EntryRow);
  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: authData.user.id,
    action: 'production_cost_entry.created',
    entityType: 'production_cost_entry',
    entityId: entry.id,
    metadata: { periodYear, category: entry.category, amountCents: entry.amountCents },
  });
  return entry;
}

export async function deleteProductionCostEntry(entryId: string, farmId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from('production_cost_entries')
    .delete()
    .eq('id', entryId)
    .eq('farm_id', farmId);

  if (error) throw new Error(error.message);
  await recordAuditEvent({
    farmId,
    action: 'production_cost_entry.deleted',
    entityType: 'production_cost_entry',
    entityId: entryId,
  });
}
