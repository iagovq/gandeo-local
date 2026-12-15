import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { buildAnimalFeedTimeline } from '@/lib/domain/feed/feed-timeline';
import { createClient } from '@/lib/supabase/server';
import { selectAllPages } from '@/lib/supabase/select-all-pages';
import type {
  AnimalFeedAssignment,
  AnimalFeedOverride,
  AnimalFeedRecord,
  AnimalFeedOverview,
  AssignFeedPlanInput,
  AssignFeedPlanToLotInput,
  CreateAnimalFeedOverrideInput,
  CreateAnimalFeedRecordInput,
  CreateFeedPlanInput,
  CreateFeedPlanLineInput,
  FeedPlan,
  FeedPlanLine,
  FeedPlanLotAssignment,
} from '@/lib/domain/feed/feed.types';
import {
  feedFrequencies,
  feedPlanStages,
  feedQuantityScopes,
  feedQuantityUnits,
} from '@/lib/domain/feed/feed.types';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

function required(value: string | null | undefined, code: string) {
  const normalized = value?.trim();
  if (!normalized) throw new Error(code);
  return normalized;
}

function optional(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized || null;
}

function date(value: string | null | undefined, code: string, fallback?: string) {
  const normalized = optional(value) ?? fallback ?? new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) throw new Error(code);
  return normalized;
}

function quantity(value: string | null | undefined, allowEmpty = false) {
  const normalized = optional(value)?.replace(',', '.');
  if (normalized == null && allowEmpty) return null;
  const parsed = normalized ? Number(normalized) : NaN;
  if (!Number.isFinite(parsed) || parsed <= 0) throw new Error('feed_plan_quantity_invalid');
  return parsed.toFixed(3);
}

function recordQuantity(value: string | null | undefined) {
  const normalized = optional(value)?.replace(',', '.');
  if (normalized == null) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error('animal_feed_quantity_invalid');
  return parsed.toFixed(3);
}

function enumValue<T extends readonly string[]>(value: string | null | undefined, values: T, code: string) {
  const normalized = optional(value);
  if (!normalized || !values.includes(normalized)) throw new Error(code);
  return normalized as T[number];
}

async function getUser(supabase: SupabaseClient) {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw new Error(error.message);
  if (!data.user) throw new Error('Authentication required');
  return data.user;
}

function relation<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function mapLine(row: Record<string, unknown>): FeedPlanLine {
  const product = relation(row.feed_products as { name?: string | null } | { name?: string | null }[] | null);
  return {
    id: String(row.id),
    farmId: String(row.farm_id),
    feedPlanId: String(row.feed_plan_id),
    feedProductId: String(row.feed_product_id),
    productName: product?.name ?? null,
    quantityKgPerDay: row.quantity_kg_per_day == null ? null : String(row.quantity_kg_per_day),
    quantityUnit: (row.quantity_unit as FeedPlanLine['quantityUnit']) ?? 'kg',
    frequency: (row.frequency as FeedPlanLine['frequency']) ?? 'daily',
    quantityScope: (row.quantity_scope as FeedPlanLine['quantityScope']) ?? 'animal',
    schedule: (row.schedule as string | null) ?? null,
    optional: Boolean(row.optional),
    notes: (row.notes as string | null) ?? null,
  };
}

function mapPlan(row: Record<string, unknown>): FeedPlan {
  const lines = Array.isArray(row.feed_plan_lines)
    ? (row.feed_plan_lines as Record<string, unknown>[]).map(mapLine)
    : [];
  return {
    id: String(row.id),
    farmId: String(row.farm_id),
    name: String(row.name),
    stage: row.stage as FeedPlan['stage'],
    active: Boolean(row.active),
    notes: (row.notes as string | null) ?? null,
    lines,
  };
}

function mapAssignment(row: Record<string, unknown>): AnimalFeedAssignment {
  const plan = relation(row.feed_plans as { name?: string | null } | { name?: string | null }[] | null);
  const animal = relation(row.animals as { ear_tag?: string; name?: string | null } | { ear_tag?: string; name?: string | null }[] | null);
  return {
    id: String(row.id),
    farmId: String(row.farm_id),
    feedPlanId: String(row.feed_plan_id),
    feedPlanName: plan?.name ?? null,
    animalId: String(row.animal_id),
    animalLabel: animal ? `${animal.ear_tag}${animal.name ? ` · ${animal.name}` : ''}` : null,
    startDate: String(row.start_date),
    endDate: (row.end_date as string | null) ?? null,
  };
}

function mapLotAssignment(row: Record<string, unknown>): FeedPlanLotAssignment {
  const plan = relation(row.feed_plans as { name?: string | null } | { name?: string | null }[] | null);
  const lot = relation(row.lots as { name?: string | null } | { name?: string | null }[] | null);
  return {
    id: String(row.id),
    farmId: String(row.farm_id),
    feedPlanId: String(row.feed_plan_id),
    feedPlanName: plan?.name ?? null,
    lotId: String(row.lot_id),
    lotName: lot?.name ?? null,
    startDate: String(row.start_date),
    endDate: (row.end_date as string | null) ?? null,
  };
}

function mapOverride(row: Record<string, unknown>): AnimalFeedOverride {
  const product = relation(row.feed_products as { name?: string | null } | { name?: string | null }[] | null);
  const animal = relation(row.animals as { ear_tag?: string; name?: string | null } | { ear_tag?: string; name?: string | null }[] | null);
  return {
    id: String(row.id),
    farmId: String(row.farm_id),
    animalId: String(row.animal_id),
    animalLabel: animal ? `${animal.ear_tag}${animal.name ? ` · ${animal.name}` : ''}` : null,
    feedProductId: String(row.feed_product_id),
    productName: product?.name ?? null,
    startDate: String(row.start_date),
    endDate: (row.end_date as string | null) ?? null,
    quantityKgPerDay: String(row.quantity_kg_per_day),
    reason: (row.reason as string | null) ?? null,
  };
}

function mapRecord(row: Record<string, unknown>): AnimalFeedRecord {
  const product = relation(row.feed_products as { name?: string | null } | { name?: string | null }[] | null);
  return {
    id: String(row.id),
    farmId: String(row.farm_id),
    animalId: String(row.animal_id),
    feedProductId: (row.feed_product_id as string | null) ?? null,
    productNameSnapshot: (row.product_name_snapshot as string | null) ?? product?.name ?? null,
    recordDate: String(row.record_date),
    quantityKg: row.quantity_kg == null ? null : String(row.quantity_kg),
    optionCode: (row.option_code as string | null) ?? null,
    notes: (row.notes as string | null) ?? null,
  };
}

const feedPlanSelect = 'id,farm_id,name,stage,active,notes,feed_plan_lines(id,farm_id,feed_plan_id,feed_product_id,quantity_kg_per_day,quantity_unit,frequency,quantity_scope,schedule,optional,notes,feed_products(name))';

export async function getFeedPlansForFarm(
  farmId: string,
  customClient?: SupabaseClient,
  includeInactive = false,
) {
  const supabase = customClient ?? await createClient();
  let query = supabase
    .from('feed_plans')
    .select(feedPlanSelect)
    .eq('farm_id', farmId);
  if (!includeInactive) {
    query = query.eq('active', true);
  }
  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(mapPlan);
}

export async function getAnimalFeedAssignmentsForFarm(
  farmId: string,
  customClient?: SupabaseClient,
  animalId?: string,
) {
  const supabase = customClient ?? await createClient();
  let query = supabase
    .from('animal_feed_assignments')
    .select('id,farm_id,feed_plan_id,animal_id,start_date,end_date,feed_plans(name),animals(ear_tag,name)')
    .eq('farm_id', farmId);
  if (animalId) query = query.eq('animal_id', animalId);
  const { data, error } = await query.order('start_date', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(mapAssignment);
}

export async function getFeedPlanLotAssignmentsForFarm(
  farmId: string,
  customClient?: SupabaseClient,
  lotIds?: string[],
) {
  const supabase = customClient ?? await createClient();
  let query = supabase
    .from('feed_plan_lot_assignments')
    .select('id,farm_id,feed_plan_id,lot_id,start_date,end_date,feed_plans(name),lots(name)')
    .eq('farm_id', farmId);
  if (lotIds) {
    if (lotIds.length === 0) return [];
    query = query.in('lot_id', lotIds);
  }
  const { data, error } = await query.order('start_date', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(mapLotAssignment);
}

export async function getAnimalFeedOverridesForFarm(
  farmId: string,
  customClient?: SupabaseClient,
  animalId?: string,
) {
  const supabase = customClient ?? await createClient();
  let query = supabase
    .from('animal_feed_overrides')
    .select('id,farm_id,animal_id,feed_product_id,start_date,end_date,quantity_kg_per_day,reason,feed_products(name),animals(ear_tag,name)')
    .eq('farm_id', farmId);
  if (animalId) query = query.eq('animal_id', animalId);
  const { data, error } = await query.order('start_date', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(mapOverride);
}

export async function getAnimalFeedRecordsForFarm(
  farmId: string,
  customClient?: SupabaseClient,
  animalId?: string,
) {
  const supabase = customClient ?? await createClient();
  let query = supabase
    .from('animal_feed_records')
    .select('id,farm_id,animal_id,feed_product_id,product_name_snapshot,record_date,quantity_kg,option_code,notes,feed_products(name)')
    .eq('farm_id', farmId);
  if (animalId) query = query.eq('animal_id', animalId);
  const rows = await selectAllPages<Record<string, unknown>>(async (from, to) => {
    const { data, error } = await query
      .order('record_date', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to);
    return { data: (data ?? null) as Record<string, unknown>[] | null, error };
  });
  return rows.map(mapRecord);
}

export async function getAnimalFeedOverviewForAnimal(
  farmId: string,
  animalId: string,
  customClient?: SupabaseClient,
): Promise<AnimalFeedOverview> {
  const supabase = customClient ?? await createClient();
  const membershipsResult = await supabase
    .from('animal_lot_memberships')
    .select('animal_id,lot_id,joined_at,left_at')
    .eq('farm_id', farmId)
    .eq('animal_id', animalId);
  if (membershipsResult.error) throw new Error(membershipsResult.error.message);
  const memberships = (membershipsResult.data ?? []).map((membership) => ({
    animalId: String(membership.animal_id),
    lotId: String(membership.lot_id),
    joinedAt: String(membership.joined_at).slice(0, 10),
    leftAt: membership.left_at ? String(membership.left_at).slice(0, 10) : null,
  }));
  const lotIds = [...new Set(memberships.map((membership) => membership.lotId))];
  const [plans, assignments, lotAssignments, overrides, records] = await Promise.all([
    getFeedPlansForFarm(farmId, supabase, true),
    getAnimalFeedAssignmentsForFarm(farmId, supabase, animalId),
    getFeedPlanLotAssignmentsForFarm(farmId, supabase, lotIds),
    getAnimalFeedOverridesForFarm(farmId, supabase, animalId),
    getAnimalFeedRecordsForFarm(farmId, supabase, animalId),
  ]);

  return {
    assignments,
    lotAssignments,
    overrides,
    records,
    timeline: buildAnimalFeedTimeline({
      animalId,
      plans,
      lotAssignments,
      memberships,
      assignments,
      overrides,
      records,
    }),
  };
}

export async function createFeedPlanForFarm(input: CreateFeedPlanInput) {
  const name = required(input.name, 'feed_plan_name_required');
  if (!feedPlanStages.includes(input.stage)) throw new Error('feed_plan_stage_invalid');
  const supabase = await createClient();
  const user = await getUser(supabase);
  const { data, error } = await supabase.from('feed_plans').insert({
    farm_id: input.farmId,
    name,
    stage: input.stage,
    notes: optional(input.notes),
    created_by: user.id,
  }).select('id,farm_id,name,stage,active,notes').single();
  if (error) throw new Error(error.code === '23505' ? 'feed_plan_duplicate' : error.message);
  await recordAuditEvent({ farmId: input.farmId, actorUserId: user.id, action: 'feed_plan.created', entityType: 'feed_plan', entityId: String(data.id), metadata: { name, stage: input.stage } });
  return mapPlan(data as Record<string, unknown>);
}

export async function createFeedPlanLineForFarm(input: CreateFeedPlanLineInput) {
  const supabase = await createClient();
  const user = await getUser(supabase);
  const quantityUnit = enumValue(input.quantityUnit ?? 'kg', feedQuantityUnits, 'feed_plan_unit_invalid');
  const frequency = enumValue(input.frequency ?? 'daily', feedFrequencies, 'feed_plan_frequency_invalid');
  const quantityScope = enumValue(input.quantityScope ?? 'animal', feedQuantityScopes, 'feed_plan_scope_invalid');
  const { data, error } = await supabase.from('feed_plan_lines').insert({
    farm_id: input.farmId,
    feed_plan_id: required(input.feedPlanId, 'feed_plan_required'),
    feed_product_id: required(input.feedProductId, 'feed_product_required'),
    quantity_kg_per_day: quantity(input.quantityKgPerDay, true),
    quantity_unit: quantityUnit,
    frequency,
    quantity_scope: quantityScope,
    schedule: optional(input.schedule),
    optional: Boolean(input.optional),
    notes: optional(input.notes),
    created_by: user.id,
  }).select('id,farm_id,feed_plan_id,feed_product_id,quantity_kg_per_day,quantity_unit,frequency,quantity_scope,schedule,optional,notes,feed_products(name)').single();
  if (error) throw new Error(error.message);
  await recordAuditEvent({ farmId: input.farmId, actorUserId: user.id, action: 'feed_plan.line_created', entityType: 'feed_plan_line', entityId: String(data.id), metadata: { feedPlanId: input.feedPlanId } });
  return mapLine(data as Record<string, unknown>);
}

function validateDateRange(startDate: string, endDate: string | null) {
  if (endDate && endDate < startDate) throw new Error('feed_assignment_dates_invalid');
}

async function assignFeedAtomic(input: {
  farmId: string; kind: 'animal' | 'lot' | 'override'; targetId: string;
  referenceId: string; startDate: string; endDate?: string | null;
  replaceExisting?: boolean; amount?: string; reason?: string | null;
}) {
  const startDate = date(input.startDate, 'feed_assignment_date_invalid');
  const endDate = input.endDate ? date(input.endDate, 'feed_assignment_date_invalid') : null;
  validateDateRange(startDate, endDate);
  const supabase = await createClient();
  await getUser(supabase);
  const { data, error } = await supabase.rpc('assign_feed_atomic', {
    p_farm_id: input.farmId, p_kind: input.kind, p_target_id: input.targetId,
    p_reference_id: input.referenceId, p_start_date: startDate, p_end_date: endDate,
    p_replace: Boolean(input.replaceExisting), p_quantity: input.amount ?? null,
    p_reason: optional(input.reason),
  });
  if (error) throw new Error(error.code === '23505' ? 'feed_assignment_duplicate' : error.message);
  if (!data) throw new Error('feed_assignment_result_missing');
  return data;
}

export async function assignFeedPlanToAnimalForFarm(input: AssignFeedPlanInput) {
  return assignFeedAtomic({ ...input, kind: 'animal',
    targetId: required(input.animalId, 'animal_required'),
    referenceId: required(input.feedPlanId, 'feed_plan_required'),
    startDate: input.startDate ?? new Date().toISOString().slice(0, 10),
  });
}

export async function assignFeedPlanToLotForFarm(input: AssignFeedPlanToLotInput) {
  return assignFeedAtomic({ ...input, kind: 'lot',
    targetId: required(input.lotId, 'lot_required'),
    referenceId: required(input.feedPlanId, 'feed_plan_required'),
    startDate: input.startDate ?? new Date().toISOString().slice(0, 10),
  });
}

export async function createAnimalFeedOverrideForFarm(input: CreateAnimalFeedOverrideInput & { replaceExisting?: boolean }) {
  return assignFeedAtomic({ ...input, kind: 'override',
    targetId: required(input.animalId, 'animal_required'),
    referenceId: required(input.feedProductId, 'feed_product_required'),
    amount: quantity(input.quantityKgPerDay)!,
    startDate: input.startDate ?? new Date().toISOString().slice(0, 10),
  });
}

export async function createAnimalFeedRecordForFarm(input: CreateAnimalFeedRecordInput) {
  const recordDate = date(input.recordDate, 'animal_feed_date_invalid');
  const feedProductId = optional(input.feedProductId);
  const quantityKg = recordQuantity(input.quantityKg);
  const supabase = await createClient();
  const user = await getUser(supabase);
  let productNameSnapshot: string | null = null;

  if (feedProductId) {
    const { data: product, error: productError } = await supabase
      .from('feed_products')
      .select('name')
      .eq('farm_id', input.farmId)
      .eq('id', feedProductId)
      .maybeSingle();
    if (productError) throw new Error(productError.message);
    productNameSnapshot = (product?.name as string | null) ?? null;
  }

  const { data, error } = await supabase.from('animal_feed_records').insert({
    farm_id: input.farmId,
    animal_id: required(input.animalId, 'animal_required'),
    feed_product_id: feedProductId,
    product_name_snapshot: productNameSnapshot,
    record_date: recordDate,
    quantity_kg: quantityKg,
    option_code: optional(input.optionCode),
    notes: optional(input.notes),
    created_by: user.id,
  }).select('id,farm_id,animal_id,feed_product_id,product_name_snapshot,record_date,quantity_kg,option_code,notes').single();
  if (error) throw new Error(error.message);
  await recordAuditEvent({ farmId: input.farmId, actorUserId: user.id, action: 'animal_feed.record_created', entityType: 'animal_feed_record', entityId: String(data.id), metadata: { animalId: input.animalId, productNameSnapshot } });
  return data;
}
