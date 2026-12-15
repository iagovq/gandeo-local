import { getAnimalsForFarm } from '@/lib/domain/animals/animal.service';
import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { createClient } from '@/lib/supabase/server';
import {
  buildManagementAnimalStats,
  buildManagementAnnualStats,
  buildManagementLotSnapshots,
  deriveManagementAttention,
} from './management.stats';
import type {
  ManagementAlertKind,
  ManagementAlertPreferences,
  ManagementFeedLine,
  ManagementFeedPlan,
  ManagementOverview,
  ManagementSourceData,
} from './management.types';
import type { FeedProductCategory } from '@/lib/domain/feed/feed.types';

const defaultPreferences: ManagementAlertPreferences = {
  enabled: false,
  lotChanges: true,
  incompleteData: true,
  annualReview: true,
};

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

function relation<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function optional(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized || null;
}

function required(value: string | null | undefined, code: string) {
  const normalized = optional(value);
  if (!normalized) throw new Error(code);
  return normalized;
}

function date(value: string | null | undefined, code: string) {
  const normalized = required(value, code);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) throw new Error(code);
  return normalized;
}

function previousDate(value: string) {
  const current = new Date(`${value}T00:00:00.000Z`);
  current.setUTCDate(current.getUTCDate() - 1);
  return current.toISOString().slice(0, 10);
}

async function getUser(supabase: SupabaseClient) {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw new Error(error.message);
  if (!data.user) throw new Error('Authentication required');
  return data.user;
}

function mapPreferences(row: Record<string, unknown> | null | undefined): ManagementAlertPreferences {
  if (!row) return defaultPreferences;
  return {
    enabled: Boolean(row.enabled),
    lotChanges: row.lot_changes == null ? true : Boolean(row.lot_changes),
    incompleteData: row.incomplete_data == null ? true : Boolean(row.incomplete_data),
    annualReview: row.annual_review == null ? true : Boolean(row.annual_review),
  };
}

function mapFeedPlan(row: Record<string, unknown>): ManagementFeedPlan {
  const lines = Array.isArray(row.feed_plan_lines) ? row.feed_plan_lines : [];
  return {
    id: String(row.id),
    name: String(row.name),
    lines: lines.map((line) => {
      const record = line as Record<string, unknown>;
      const product = relation(record.feed_products as Record<string, unknown> | Record<string, unknown>[] | null);
      return {
        productId: String(record.feed_product_id),
        productName: String(product?.name ?? 'Alimento sin nombre'),
        category: (product?.category as FeedProductCategory) ?? 'other',
        quantityKgPerDay: record.quantity_kg_per_day == null ? null : Number(record.quantity_kg_per_day),
        frequency: (record.frequency as ManagementFeedLine['frequency']) ?? 'daily',
        quantityScope: (record.quantity_scope as ManagementFeedLine['quantityScope']) ?? 'animal',
      };
    }),
  };
}

export async function getManagementSourceDataForFarm(
  farmId: string,
  customClient?: SupabaseClient,
): Promise<ManagementSourceData> {
  const supabase = customClient ?? await createClient();
  const [animals, lotsResult, pasturesResult, membershipsResult, rotationsResult, plansResult, lotAssignmentsResult, animalAssignmentsResult, overridesResult, recordsResult, productsResult, movementsResult, exposuresResult, preferencesResult] = await Promise.all([
    getAnimalsForFarm(farmId, supabase),
    supabase.from('lots').select('id,name,purpose,management_family,status').eq('farm_id', farmId),
    supabase.from('pastures').select('id,name').eq('farm_id', farmId),
    supabase.from('animal_lot_memberships').select('id,animal_id,lot_id,joined_at,left_at').eq('farm_id', farmId),
    supabase.from('pasture_rotations').select('id,pasture_id,lot_id,start_date,end_date,pastures(name)').eq('farm_id', farmId),
    supabase.from('feed_plans').select('id,name,feed_plan_lines(feed_product_id,quantity_kg_per_day,frequency,quantity_scope,feed_products(id,name,category))').eq('farm_id', farmId),
    supabase.from('feed_plan_lot_assignments').select('lot_id,feed_plan_id,start_date,end_date').eq('farm_id', farmId),
    supabase.from('animal_feed_assignments').select('animal_id,feed_plan_id,start_date,end_date').eq('farm_id', farmId),
    supabase.from('animal_feed_overrides').select('animal_id,feed_product_id,start_date,end_date,quantity_kg_per_day,feed_products(name,category)').eq('farm_id', farmId),
    supabase.from('animal_feed_records').select('animal_id,feed_product_id,product_name_snapshot,record_date,feed_products(category)').eq('farm_id', farmId),
    supabase.from('feed_products').select('id,name,category').eq('farm_id', farmId),
    supabase.from('feed_stock_movements').select('product_id,type,quantity_kg,movement_date,unit_cost_eur,transaction_id').eq('farm_id', farmId),
    supabase.from('lot_sire_exposures').select('id,lot_id,sire_id,sire_name,start_date,end_date,certainty,notes').eq('farm_id', farmId),
    supabase.from('management_alert_preferences').select('enabled,lot_changes,incomplete_data,annual_review').eq('farm_id', farmId).maybeSingle(),
  ]);

  const results = [lotsResult, pasturesResult, membershipsResult, rotationsResult, plansResult, lotAssignmentsResult, animalAssignmentsResult, overridesResult, recordsResult, productsResult, movementsResult, exposuresResult, preferencesResult];
  const failed = results.find((result) => result.error);
  if (failed?.error) throw new Error(failed.error.message);

  const movementRows = (movementsResult.data ?? []) as Record<string, unknown>[];
  const transactionIds = [...new Set(movementRows.map((row) => String(row.transaction_id ?? '')).filter(Boolean))];
  const transactionsResult = transactionIds.length > 0
    ? await supabase.from('transactions').select('id,total_amount').eq('farm_id', farmId).in('id', transactionIds)
    : { data: [], error: null };
  if (transactionsResult.error) throw new Error(transactionsResult.error.message);
  const transactionTotals = new Map(((transactionsResult.data ?? []) as Record<string, unknown>[]).map((row) => [String(row.id), row.total_amount == null ? null : Number(row.total_amount)]));

  const animalsForStats = animals.map((animal) => ({
    id: animal.id,
    earTag: animal.earTag,
    name: animal.name,
    sex: animal.sex,
    status: animal.status,
  }));
  const lotRows = (lotsResult.data ?? []) as Record<string, unknown>[];
  const lots = lotRows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    purpose: row.purpose as ManagementSourceData['lots'][number]['purpose'],
    managementFamily: (row.management_family as ManagementSourceData['lots'][number]['managementFamily']) ?? 'other',
    status: row.status as 'active' | 'archived',
  }));
  const pastures = ((pasturesResult.data ?? []) as Record<string, unknown>[]).map((row) => ({
    id: String(row.id),
    name: String(row.name),
  }));
  const pastureNames = new Map<string, string>(((rotationsResult.data ?? []) as Record<string, unknown>[]).map((row) => {
    const pasture = relation(row.pastures as Record<string, unknown> | Record<string, unknown>[] | null);
    return [String(row.pasture_id), String(pasture?.name ?? 'Parcela')];
  }));

  return {
    animals: animalsForStats,
    lots,
    pastures,
    memberships: ((membershipsResult.data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      animalId: String(row.animal_id),
      lotId: String(row.lot_id),
      joinedDate: String(row.joined_at).slice(0, 10),
      leftDateExclusive: row.left_at ? String(row.left_at).slice(0, 10) : null,
    })),
    rotations: ((rotationsResult.data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      pastureId: String(row.pasture_id),
      pastureName: pastureNames.get(String(row.pasture_id)) ?? 'Parcela',
      lotId: String(row.lot_id),
      startDate: String(row.start_date),
      endDate: row.end_date ? String(row.end_date) : null,
    })),
    feedPlans: ((plansResult.data ?? []) as Record<string, unknown>[]).map(mapFeedPlan),
    lotFeedAssignments: ((lotAssignmentsResult.data ?? []) as Record<string, unknown>[]).map((row) => ({
      lotId: String(row.lot_id),
      feedPlanId: String(row.feed_plan_id),
      startDate: String(row.start_date),
      endDate: row.end_date ? String(row.end_date) : null,
    })),
    animalFeedAssignments: ((animalAssignmentsResult.data ?? []) as Record<string, unknown>[]).map((row) => ({
      animalId: String(row.animal_id),
      feedPlanId: String(row.feed_plan_id),
      startDate: String(row.start_date),
      endDate: row.end_date ? String(row.end_date) : null,
    })),
    feedOverrides: ((overridesResult.data ?? []) as Record<string, unknown>[]).map((row) => {
      const product = relation(row.feed_products as Record<string, unknown> | Record<string, unknown>[] | null);
      return {
        animalId: String(row.animal_id),
        productId: String(row.feed_product_id),
        productName: String(product?.name ?? 'Alimento'),
        category: (product?.category as FeedProductCategory) ?? 'other',
        startDate: String(row.start_date),
        endDate: row.end_date ? String(row.end_date) : null,
        quantityKgPerDay: Number(row.quantity_kg_per_day),
      };
    }),
    feedRecords: ((recordsResult.data ?? []) as Record<string, unknown>[]).map((row) => {
      const product = relation(row.feed_products as Record<string, unknown> | Record<string, unknown>[] | null);
      return {
        animalId: String(row.animal_id),
        productId: row.feed_product_id ? String(row.feed_product_id) : null,
        productName: row.product_name_snapshot ? String(row.product_name_snapshot) : null,
        category: product?.category as FeedProductCategory | null,
        recordDate: String(row.record_date),
      };
    }),
    feedMovements: movementRows.map((row) => ({
      productId: String(row.product_id),
      type: row.type as 'in' | 'out' | 'adjustment',
      quantityKg: Number(row.quantity_kg),
      movementDate: String(row.movement_date),
      unitCostEur: row.unit_cost_eur == null ? null : Number(row.unit_cost_eur),
      transactionTotalEur: row.transaction_id ? transactionTotals.get(String(row.transaction_id)) ?? null : null,
    })),
    exposures: ((exposuresResult.data ?? []) as Record<string, unknown>[]).map((row) => {
      const sire = animals.find((animal) => animal.id === row.sire_id);
      return {
        id: String(row.id),
        lotId: String(row.lot_id),
        sireId: row.sire_id ? String(row.sire_id) : null,
        sireLabel: row.sire_name ? String(row.sire_name) : sire?.name ? `${sire.earTag} · ${sire.name}` : sire?.earTag ?? 'Toro sin identificar',
        startDate: String(row.start_date),
        endDate: row.end_date ? String(row.end_date) : null,
        certainty: (row.certainty as 'observed' | 'possible' | 'unknown') ?? 'observed',
        notes: row.notes ? String(row.notes) : null,
      };
    }),
    preferences: mapPreferences(preferencesResult.data as Record<string, unknown> | null),
  };
}

export async function getManagementOverviewForFarm(farmId: string, year: number) {
  const source = await getManagementSourceDataForFarm(farmId);
  const trackedAnimals = source.animals.filter((animal) => animal.status !== 'archived');
  const animalStats = trackedAnimals.map((animal) => buildManagementAnimalStats(source, animal.id, year));
  const annual = [year - 2, year - 1, year].map((item) => buildManagementAnnualStats(source, item));
  const overview: ManagementOverview = {
    year,
    lots: source.lots,
    pastures: source.pastures,
    rotations: source.rotations,
    lotSnapshots: buildManagementLotSnapshots(source),
    animals: source.animals as ManagementOverview['animals'],
    animalStats,
    annual,
    attention: deriveManagementAttention(source, year, animalStats),
    preferences: source.preferences,
  };
  return overview;
}

export async function createLotSireExposure(input: {
  farmId: string;
  lotId: string;
  sireId?: string | null;
  sireName?: string | null;
  startDate: string;
  endDate?: string | null;
  certainty?: 'observed' | 'possible' | 'unknown';
  notes?: string | null;
}) {
  const supabase = await createClient();
  const user = await getUser(supabase);
  const startDate = date(input.startDate, 'management_date_invalid');
  const endDate = optional(input.endDate);
  if (endDate && (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate)) throw new Error('management_date_order_invalid');
  const sireId = optional(input.sireId);
  const sireName = optional(input.sireName);
  if (!sireId && !sireName) throw new Error('management_sire_required');
  if (sireId) {
    const sire = await supabase.from('animals').select('id,sex,status').eq('farm_id', input.farmId).eq('id', sireId).maybeSingle();
    if (sire.error) throw new Error(sire.error.message);
    if (!sire.data || sire.data.sex !== 'male' || sire.data.status !== 'active') throw new Error('management_sire_invalid');
  }
  if (!['observed', 'possible', 'unknown'].includes(input.certainty ?? 'observed')) throw new Error('management_certainty_invalid');

  const { data, error } = await supabase.from('lot_sire_exposures').insert({
    farm_id: input.farmId,
    lot_id: required(input.lotId, 'lot_required'),
    sire_id: sireId,
    sire_name: sireName,
    start_date: startDate,
    end_date: endDate,
    certainty: input.certainty ?? 'observed',
    notes: optional(input.notes),
    created_by: user.id,
  }).select('id').single();
  if (error) throw new Error(error.message);
  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: user.id,
    action: 'lot.sire_exposure_created',
    entityType: 'lot_sire_exposure',
    entityId: String(data.id),
    metadata: { lotId: input.lotId, sireId, certainty: input.certainty ?? 'observed' },
  });
}

const quickTemplateDefinitions = {
  pasture: { name: 'Pasto 100 %', categories: ['pasture'] as FeedProductCategory[] },
  pasture_grass_silage: { name: 'Pasto + silo de hierba', categories: ['pasture', 'grass_silage'] as FeedProductCategory[] },
  hay_corn_silage: { name: 'Hierba seca + silo de maíz', categories: ['hay', 'corn_silage'] as FeedProductCategory[] },
  concentrate_hay: { name: 'Pienso + hierba seca', categories: ['concentrate', 'hay'] as FeedProductCategory[] },
};

const quickProductNames: Record<FeedProductCategory, string> = {
  pasture: 'Pasto',
  hay: 'Hierba seca',
  grass_silage: 'Silo de hierba',
  corn_silage: 'Silo de maíz',
  concentrate: 'Pienso',
  mineral: 'Mineral',
  supplement: 'Suplemento',
  water: 'Agua',
  other: 'Alimento sin clasificar',
};

export async function createQuickFeedTemplateForFarm(input: {
  farmId: string;
  lotId: string;
  template: keyof typeof quickTemplateDefinitions;
  startDate: string;
}) {
  const definition = quickTemplateDefinitions[input.template];
  if (!definition) throw new Error('management_template_invalid');
  const startDate = date(input.startDate, 'management_date_invalid');
  const supabase = await createClient();
  const user = await getUser(supabase);
  const requestedNames = definition.categories.map((category) => quickProductNames[category]);
  const existingProducts = await supabase
    .from('feed_products')
    .select('id,name')
    .eq('farm_id', input.farmId)
    .in('name', requestedNames);
  if (existingProducts.error) throw new Error(existingProducts.error.message);

  const productIdByName = new Map(
    (existingProducts.data ?? []).map((row) => [String(row.name), String(row.id)]),
  );
  const missingCategories = definition.categories.filter(
    (category) => !productIdByName.has(quickProductNames[category]),
  );

  if (missingCategories.length > 0) {
    const createdProducts = await supabase
      .from('feed_products')
      .insert(
        missingCategories.map((category) => ({
          farm_id: input.farmId,
          name: quickProductNames[category],
          category,
          created_by: user.id,
        })),
      )
      .select('id,name');
    if (createdProducts.error) throw new Error(createdProducts.error.message);
    for (const row of createdProducts.data ?? []) {
      productIdByName.set(String(row.name), String(row.id));
    }
  }

  const productIds = definition.categories
    .map((category) => productIdByName.get(quickProductNames[category]))
    .filter((id): id is string => Boolean(id));

  const plan = await supabase.from('feed_plans').insert({
    farm_id: input.farmId,
    name: `${definition.name} · ${startDate}`,
    stage: 'custom',
    active: true,
    notes: 'Creada desde una plantilla rápida de manejo.',
    created_by: user.id,
  }).select('id').single();
  if (plan.error) throw new Error(plan.error.message);

  const lines = productIds.map((productId) => ({
    farm_id: input.farmId,
    feed_plan_id: String(plan.data.id),
    feed_product_id: productId,
    quantity_kg_per_day: null,
    quantity_unit: 'kg',
    frequency: 'daily',
    quantity_scope: 'animal',
    optional: false,
    created_by: user.id,
  }));
  const linesResult = await supabase.from('feed_plan_lines').insert(lines);
  if (linesResult.error) throw new Error(linesResult.error.message);

  const closeResult = await supabase.from('feed_plan_lot_assignments')
    .update({ end_date: previousDate(startDate) })
    .eq('farm_id', input.farmId)
    .eq('lot_id', input.lotId)
    .lte('start_date', startDate)
    .or(`end_date.is.null,end_date.gte.${startDate}`);
  if (closeResult.error) throw new Error(closeResult.error.message);

  const assignment = await supabase.from('feed_plan_lot_assignments').insert({
    farm_id: input.farmId,
    feed_plan_id: String(plan.data.id),
    lot_id: input.lotId,
    start_date: startDate,
    created_by: user.id,
  }).select('id').single();
  if (assignment.error) throw new Error(assignment.error.message);

  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: user.id,
    action: 'feed_plan.quick_template_created',
    entityType: 'feed_plan_lot_assignment',
    entityId: String(assignment.data.id),
    metadata: { lotId: input.lotId, template: input.template, startDate },
  });
}

export async function updateManagementAlertPreferences(input: {
  farmId: string;
  enabled: boolean;
  lotChanges: boolean;
  incompleteData: boolean;
  annualReview: boolean;
}) {
  const supabase = await createClient();
  const user = await getUser(supabase);
  const { error } = await supabase.from('management_alert_preferences').upsert({
    farm_id: input.farmId,
    enabled: input.enabled,
    lot_changes: input.lotChanges,
    incomplete_data: input.incompleteData,
    annual_review: input.annualReview,
    created_by: user.id,
  }, { onConflict: 'farm_id' });
  if (error) throw new Error(error.message);

  if (input.enabled) {
    await syncManagementAttentionAlerts(input.farmId);
  } else {
    await supabase.from('alerts')
      .update({ resolved_at: new Date().toISOString(), resolved_by: user.id })
      .eq('farm_id', input.farmId)
      .eq('reference_type', 'management')
      .is('resolved_at', null);
  }
}

const alertPreferenceKey: Record<ManagementAlertKind, keyof ManagementAlertPreferences> = {
  lotChanges: 'lotChanges',
  incompleteData: 'incompleteData',
  annualReview: 'annualReview',
};

export async function recordManagementAlertForFarm(input: {
  farmId: string;
  kind: ManagementAlertKind;
  referenceId: string;
  title: string;
  description: string;
  priority?: 'low' | 'medium' | 'high';
}) {
  const supabase = await createClient();
  const user = await getUser(supabase);
  const { data: preference, error: preferenceError } = await supabase
    .from('management_alert_preferences')
    .select('enabled,lot_changes,incomplete_data,annual_review')
    .eq('farm_id', input.farmId)
    .maybeSingle();
  if (preferenceError) throw new Error(preferenceError.message);
  const preferences = mapPreferences(preference as Record<string, unknown> | null);
  if (!preferences.enabled || !preferences[alertPreferenceKey[input.kind]]) return;

  const { data: existing, error: existingError } = await supabase
    .from('alerts')
    .select('id')
    .eq('farm_id', input.farmId)
    .eq('reference_type', 'management')
    .eq('reference_id', input.referenceId)
    .is('resolved_at', null)
    .maybeSingle();
  if (existingError) throw new Error(existingError.message);
  if (existing) return;

  const { error } = await supabase.from('alerts').insert({
    farm_id: input.farmId,
    type: 'custom',
    category: 'other',
    title: input.title,
    description: input.description,
    reference_type: 'management',
    reference_id: input.referenceId,
    priority: input.priority ?? 'medium',
    created_by: user.id,
  });
  if (error) throw new Error(error.message);
}

async function syncManagementAttentionAlerts(farmId: string) {
  const source = await getManagementSourceDataForFarm(farmId);
  if (!source.preferences.enabled) return;
  const currentYear = new Date().getUTCFullYear();
  const attention = deriveManagementAttention(source, currentYear);
  for (const item of attention) {
    const kind: ManagementAlertKind = item.kind === 'incomplete' ? 'incompleteData' : 'annualReview';
    if (!source.preferences[alertPreferenceKey[kind]] || item.count <= 0) continue;
    await recordManagementAlertForFarm({
      farmId,
      kind,
      referenceId: `${kind}:${currentYear}`,
      title: item.title,
      description: item.detail,
      priority: item.kind === 'incomplete' ? 'medium' : 'low',
    });
  }
}
