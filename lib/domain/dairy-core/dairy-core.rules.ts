import {
  isInhibitorStatus,
  isMilkRecordScope,
  isMilkSampleContext,
  isMilkSettlementLineType,
  isMilkShift,
} from './dairy-core.schema.ts';
import type {
  DairyLactationWindow,
  InhibitorStatus,
  MilkProductionAggregate,
  MilkProductionRecordLike,
  MilkRecordScope,
  MilkSampleContext,
  MilkSettlementLineType,
  MilkShift,
  TypedMilkSampleResult,
} from './dairy-core.types.ts';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function assertDate(value: string, code: string) {
  if (!DATE_PATTERN.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00.000Z`))) {
    throw new Error(code);
  }
}

function round(value: number, digits: number) {
  const scale = 10 ** digits;
  return Math.round((value + Number.EPSILON) * scale) / scale;
}

export function validateDairyLactation(input: {
  animalSex: string;
  lactationNumber: number;
  startDate: string;
  dryDate?: string | null;
  closedDate?: string | null;
  today?: Date;
}) {
  if (input.animalSex !== 'female') throw new Error('dairy_lactation_female_required');
  if (!Number.isInteger(input.lactationNumber) || input.lactationNumber < 1) {
    throw new Error('dairy_lactation_number_invalid');
  }
  assertDate(input.startDate, 'dairy_lactation_start_invalid');
  const today = (input.today ?? new Date()).toISOString().slice(0, 10);
  if (input.startDate > today) throw new Error('dairy_lactation_future_start');

  const dryDate = input.dryDate ?? null;
  const closedDate = input.closedDate ?? null;
  if (dryDate) assertDate(dryDate, 'dairy_lactation_dates_invalid');
  if (closedDate) assertDate(closedDate, 'dairy_lactation_dates_invalid');
  if ((dryDate && dryDate < input.startDate) || (closedDate && closedDate < input.startDate)) {
    throw new Error('dairy_lactation_dates_invalid');
  }

  return {
    lactationNumber: input.lactationNumber,
    startDate: input.startDate,
    dryDate,
    closedDate,
  };
}

export function validateMilkProductionRecord(input: {
  scope: MilkRecordScope | string;
  liters: number;
  recordDate: string;
  shift: MilkShift | string;
  tankId?: string | null;
  animalId?: string | null;
  lactation?: DairyLactationWindow | null;
}) {
  if (!isMilkRecordScope(input.scope)) throw new Error('milk_record_scope_invalid');
  if (!isMilkShift(input.shift)) throw new Error('milk_record_shift_invalid');
  if (!Number.isFinite(input.liters) || input.liters <= 0) throw new Error('milk_record_liters_invalid');
  assertDate(input.recordDate, 'milk_record_date_invalid');

  if (input.scope === 'farm') {
    if (input.tankId || input.animalId || input.lactation) throw new Error('milk_record_scope_fields_invalid');
    return { scope: input.scope, liters: input.liters, recordDate: input.recordDate, shift: input.shift, tankId: null, animalId: null, lactationId: null };
  }

  if (input.scope === 'tank') {
    if (!input.tankId) throw new Error('milk_record_tank_required');
    if (input.animalId || input.lactation) throw new Error('milk_record_scope_fields_invalid');
    return { scope: input.scope, liters: input.liters, recordDate: input.recordDate, shift: input.shift, tankId: input.tankId, animalId: null, lactationId: null };
  }

  if (!input.animalId || !input.lactation || input.lactation.animalId !== input.animalId) {
    throw new Error('milk_record_lactation_required');
  }
  if (
    input.recordDate < input.lactation.startDate
    || (input.lactation.closedDate !== null && input.recordDate > input.lactation.closedDate)
  ) {
    throw new Error('milk_record_outside_lactation');
  }
  return { scope: input.scope, liters: input.liters, recordDate: input.recordDate, shift: input.shift, tankId: null, animalId: input.animalId, lactationId: input.lactation.id };
}

export function aggregateMilkProduction(
  records: readonly MilkProductionRecordLike[],
  options: { expectedSlots?: number } = {},
): MilkProductionAggregate {
  const slots = new Map<string, MilkProductionRecordLike[]>();
  for (const record of records) {
    if (record.status !== 'confirmed' || !Number.isFinite(record.liters) || record.liters <= 0) continue;
    const key = `${record.recordDate}|${record.shift}`;
    const entries = slots.get(key) ?? [];
    entries.push(record);
    slots.set(key, entries);
  }

  let measuredLiters = 0;
  let tankDerivedLiters = 0;
  let individualEstimatedLiters = 0;
  const sourceKinds = new Set<string>();

  for (const entries of slots.values()) {
    const farmRecords = entries.filter((record) => record.scope === 'farm');
    if (farmRecords.length > 1) throw new Error('milk_production_duplicate_farm_total');
    if (farmRecords.length === 1) {
      measuredLiters += farmRecords[0].liters;
      sourceKinds.add('measured');
      continue;
    }
    const tankRecords = entries.filter((record) => record.scope === 'tank');
    if (tankRecords.length > 0) {
      tankDerivedLiters += tankRecords.reduce((sum, record) => sum + record.liters, 0);
      sourceKinds.add('derived_from_tanks');
      continue;
    }
    const individualRecords = entries.filter((record) => record.scope === 'animal');
    if (individualRecords.length > 0) {
      individualEstimatedLiters += individualRecords.reduce((sum, record) => sum + record.liters, 0);
      sourceKinds.add('estimated_from_individual_controls');
    }
  }

  const coveredSlots = slots.size;
  const expectedSlots = Math.max(0, Math.trunc(options.expectedSlots ?? coveredSlots));
  const total = measuredLiters + tankDerivedLiters + individualEstimatedLiters;
  const source = sourceKinds.size === 0
    ? 'insufficient_data'
    : sourceKinds.size > 1
      ? 'mixed'
      : [...sourceKinds][0] as MilkProductionAggregate['source'];

  return {
    liters: total > 0 ? round(total, 3) : null,
    measuredLiters: round(measuredLiters, 3),
    tankDerivedLiters: round(tankDerivedLiters, 3),
    individualEstimatedLiters: round(individualEstimatedLiters, 3),
    source,
    coveredSlots,
    expectedSlots,
    coveragePercent: expectedSlots > 0 ? round(Math.min(100, coveredSlots / expectedSlots * 100), 1) : 0,
  };
}

export function summarizeLatestConfirmedProductionDay(records: readonly MilkProductionRecordLike[]) {
  const latestDate = records.find((record) => record.status === 'confirmed')?.recordDate ?? null;
  if (!latestDate) return null;
  const dayRecords = records.filter((record) => record.recordDate === latestDate && record.status === 'confirmed');
  return {
    date: latestDate,
    recordCount: dayRecords.length,
    aggregate: aggregateMilkProduction(dayRecords),
  };
}

export function validateMilkSample(input: {
  context: MilkSampleContext | string;
  sampledAt: string;
  tankId?: string | null;
  animalId?: string | null;
  deliveryId?: string | null;
  fatPercent?: number | null;
  proteinPercent?: number | null;
  lactosePercent?: number | null;
  solidsNonFatPercent?: number | null;
  caseinPercent?: number | null;
  ureaMgDl?: number | null;
  ph?: number | null;
  bhbMmolL?: number | null;
  somaticCellsPerMl?: number | null;
  bacteriaCfuPerMl?: number | null;
  freezingPointC?: number | null;
  inhibitorsStatus?: InhibitorStatus | string;
  otherResults?: Array<Partial<TypedMilkSampleResult>>;
}) {
  if (!isMilkSampleContext(input.context)) throw new Error('milk_sample_context_invalid');
  if (Number.isNaN(Date.parse(input.sampledAt))) throw new Error('milk_sample_date_invalid');
  if (input.context === 'tank' && !input.tankId) throw new Error('milk_sample_tank_required');
  if (input.context === 'animal' && !input.animalId) throw new Error('milk_sample_animal_required');
  if (input.context === 'delivery' && !input.deliveryId) throw new Error('milk_sample_delivery_required');
  for (const value of [input.fatPercent, input.proteinPercent, input.lactosePercent, input.solidsNonFatPercent, input.caseinPercent]) {
    if (value !== undefined && value !== null && (!Number.isFinite(value) || value < 0 || value > 100)) {
      throw new Error('milk_sample_percentage_invalid');
    }
  }
  for (const value of [input.somaticCellsPerMl, input.bacteriaCfuPerMl]) {
    if (value !== undefined && value !== null && (!Number.isInteger(value) || value < 0)) {
      throw new Error('milk_sample_count_invalid');
    }
  }
  for (const value of [input.ureaMgDl, input.bhbMmolL]) {
    if (value !== undefined && value !== null && (!Number.isFinite(value) || value < 0)) {
      throw new Error('milk_sample_measurement_invalid');
    }
  }
  if (input.ph !== undefined && input.ph !== null && (!Number.isFinite(input.ph) || input.ph < 0 || input.ph > 14)) {
    throw new Error('milk_sample_ph_invalid');
  }
  if (input.freezingPointC !== undefined && input.freezingPointC !== null && !Number.isFinite(input.freezingPointC)) {
    throw new Error('milk_sample_measurement_invalid');
  }
  const inhibitorsStatus = input.inhibitorsStatus ?? 'not_tested';
  if (!isInhibitorStatus(inhibitorsStatus)) throw new Error('milk_sample_inhibitors_invalid');
  const otherResults = (input.otherResults ?? []).map((result) => {
    if (!result.code?.trim()) throw new Error('milk_sample_result_code_required');
    if (!Number.isFinite(result.value)) throw new Error('milk_sample_result_value_invalid');
    if (!result.unit?.trim()) throw new Error('milk_sample_result_unit_required');
    return { code: result.code.trim(), value: result.value!, unit: result.unit.trim() };
  });

  return { ...input, context: input.context, inhibitorsStatus, otherResults };
}

export function calculateDairySettlement(input: {
  settledLiters: number;
  baseAmount: number;
  taxAmount: number;
  withholdingAmount: number;
  totalAmount: number;
  lines: Array<{ type: MilkSettlementLineType | string; amount: number }>;
}, tolerance = 0.02) {
  if (!Number.isFinite(input.settledLiters) || input.settledLiters <= 0) {
    throw new Error('milk_settlement_liters_invalid');
  }
  if ([input.baseAmount, input.taxAmount, input.withholdingAmount, input.totalAmount].some((value) => !Number.isFinite(value) || value < 0)) {
    throw new Error('milk_settlement_amount_invalid');
  }
  for (const line of input.lines) {
    if (!isMilkSettlementLineType(line.type) || !Number.isFinite(line.amount)) {
      throw new Error('milk_settlement_line_invalid');
    }
  }
  const lineTotal = round(input.lines.reduce((sum, line) => sum + line.amount, 0), 2);
  const difference = round(lineTotal - input.totalAmount, 2);
  return {
    effectivePricePerLiter: round(input.totalAmount / input.settledLiters, 6),
    lineTotal,
    difference,
    reconciled: Math.abs(difference) <= tolerance,
    tolerance,
  };
}

export function canUseMilkCommercially(
  exclusions: ReadonlyArray<{
    status: string;
    startsAt: string;
    expectedEndsAt: string | null;
    actualEndsAt?: string | null;
  }>,
  at: string,
  exception?: { confirmed: boolean; reason: string },
) {
  const timestamp = Date.parse(at);
  if (Number.isNaN(timestamp)) throw new Error('milk_commercial_date_invalid');
  const hasActiveExclusion = exclusions.some((exclusion) => {
    if (exclusion.status !== 'active') return false;
    const startsAt = Date.parse(exclusion.startsAt);
    const endsAt = Date.parse(exclusion.actualEndsAt ?? exclusion.expectedEndsAt ?? '9999-12-31T23:59:59.999Z');
    return timestamp >= startsAt && timestamp < endsAt;
  });
  if (!hasActiveExclusion) return { allowed: true, reason: 'no_active_exclusion', requiresAudit: false };
  if (exception?.confirmed && exception.reason.trim().length > 0) {
    return { allowed: true, reason: 'audited_exception', requiresAudit: true };
  }
  return { allowed: false, reason: 'active_milk_exclusion', requiresAudit: false };
}

export type DairyCommercialSummary = {
  collectedLiters: number;
  settledLiters: number;
  reconciliationDiffLiters: number;
  reconciliationDiffPct: number | null;
  totalSettledAmount: number;
  weightedAvgPricePerLiter: number | null;
  pendingDraftSettlements: number;
  activeContractsCount: number;
};

export function summarizeDairyCommercial(input: {
  deliveries: ReadonlyArray<{ liters: number; status: string }>;
  settlements: ReadonlyArray<{ settledLiters: number; totalAmount: number; transactionId?: string | null }>;
  contracts: ReadonlyArray<{ status: string }>;
}): DairyCommercialSummary {
  const collectedLiters = round(
    input.deliveries
      .filter((item) => item.status === 'collected' && Number.isFinite(item.liters) && item.liters > 0)
      .reduce((sum, item) => sum + item.liters, 0),
    2,
  );
  const settledLiters = round(
    input.settlements
      .filter((item) => Number.isFinite(item.settledLiters) && item.settledLiters > 0)
      .reduce((sum, item) => sum + item.settledLiters, 0),
    2,
  );
  const totalSettledAmount = round(
    input.settlements
      .filter((item) => Number.isFinite(item.totalAmount) && item.totalAmount >= 0)
      .reduce((sum, item) => sum + item.totalAmount, 0),
    2,
  );
  const reconciliationDiffLiters = round(collectedLiters - settledLiters, 2);
  const reconciliationDiffPct = collectedLiters > 0
    ? round((reconciliationDiffLiters / collectedLiters) * 100, 1)
    : null;
  const weightedAvgPricePerLiter = settledLiters > 0
    ? round(totalSettledAmount / settledLiters, 4)
    : null;
  const pendingDraftSettlements = input.settlements.filter((item) => !item.transactionId).length;
  const activeContractsCount = input.contracts.filter((item) => item.status === 'active').length;

  return {
    collectedLiters,
    settledLiters,
    reconciliationDiffLiters,
    reconciliationDiffPct,
    totalSettledAmount,
    weightedAvgPricePerLiter,
    pendingDraftSettlements,
    activeContractsCount,
  };
}

export type FatProteinBand = 'acidosis_watch' | 'balanced' | 'ketosis_watch';

export type DairyHerdIntelligence = {
  averageDaysInMilk: number | null;
  freshCowsCount: number;
  midLactationCount: number;
  extendedLactationCows: Array<{
    lactationId: string;
    animalId: string;
    lactationNumber: number;
    daysInMilk: number;
    startDate: string;
  }>;
  dryCowsCount: number;
  litersPerCowPerDay: number | null;
  fatToProteinRatio: number | null;
  fatProteinBand: FatProteinBand | null;
  latestScc: number | null;
  sccDeltaPct: number | null;
  highSccAnimals: Array<{
    animalId: string;
    somaticCellsPerMl: number;
    sampledAt: string;
  }>;
  positiveInhibitorsCount: number;
};

function diffUtcDays(fromDateIso: string, toDateIso: string): number | null {
  const fromMs = Date.parse(`${fromDateIso.slice(0, 10)}T00:00:00.000Z`);
  const toMs = Date.parse(`${toDateIso.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return null;
  return Math.max(0, Math.round((toMs - fromMs) / 86_400_000));
}

export function summarizeDairyHerdIntelligence(input: {
  lactations: ReadonlyArray<{
    id: string;
    animalId: string;
    lactationNumber: number;
    startDate: string;
    status: string;
  }>;
  samples: ReadonlyArray<{
    animalId?: string | null;
    sampledAt: string;
    status: string;
    fatPercent?: number | null;
    proteinPercent?: number | null;
    somaticCellsPerMl?: number | null;
    inhibitorsStatus?: string;
  }>;
  latestDailyLiters: number | null;
  cowsInMilk: number;
  today?: Date;
}): DairyHerdIntelligence {
  const todayIso = (input.today ?? new Date()).toISOString().slice(0, 10);
  const activeLactations = input.lactations.filter((item) => item.status === 'active');
  const dryCowsCount = input.lactations.filter((item) => item.status === 'dry').length;

  const dims: number[] = [];
  let freshCowsCount = 0;
  let midLactationCount = 0;
  const extendedLactationCows: DairyHerdIntelligence['extendedLactationCows'] = [];

  for (const lac of activeLactations) {
    const dim = diffUtcDays(lac.startDate, todayIso);
    if (dim === null) continue;
    dims.push(dim);
    if (dim <= 60) freshCowsCount += 1;
    else if (dim <= 200) midLactationCount += 1;
    if (dim >= 305) {
      extendedLactationCows.push({
        lactationId: lac.id,
        animalId: lac.animalId,
        lactationNumber: lac.lactationNumber,
        daysInMilk: dim,
        startDate: lac.startDate,
      });
    }
  }
  extendedLactationCows.sort((a, b) => b.daysInMilk - a.daysInMilk);

  const averageDaysInMilk = dims.length > 0
    ? Math.round(dims.reduce((sum, d) => sum + d, 0) / dims.length)
    : null;

  const litersPerCowPerDay = input.latestDailyLiters !== null && input.latestDailyLiters > 0 && input.cowsInMilk > 0
    ? round(input.latestDailyLiters / input.cowsInMilk, 1)
    : null;

  const confirmedSamples = [...input.samples]
    .filter((sample) => sample.status === 'confirmed')
    .sort((a, b) => b.sampledAt.localeCompare(a.sampledAt));

  const latestWithComposition = confirmedSamples.find(
    (sample) =>
      typeof sample.fatPercent === 'number'
      && sample.fatPercent > 0
      && typeof sample.proteinPercent === 'number'
      && sample.proteinPercent > 0,
  );
  const fatToProteinRatio = latestWithComposition
    ? round(latestWithComposition.fatPercent! / latestWithComposition.proteinPercent!, 2)
    : null;
  const fatProteinBand: FatProteinBand | null = fatToProteinRatio === null
    ? null
    : fatToProteinRatio < 1.05
      ? 'acidosis_watch'
      : fatToProteinRatio > 1.4
        ? 'ketosis_watch'
        : 'balanced';

  const herdSccSamples = confirmedSamples.filter(
    (sample) => !sample.animalId && typeof sample.somaticCellsPerMl === 'number' && sample.somaticCellsPerMl >= 0,
  );
  const sccSamples = herdSccSamples.length > 0
    ? herdSccSamples
    : confirmedSamples.filter((sample) => typeof sample.somaticCellsPerMl === 'number' && sample.somaticCellsPerMl >= 0);
  const latestScc = sccSamples[0]?.somaticCellsPerMl ?? null;
  const previousScc = sccSamples[1]?.somaticCellsPerMl ?? null;
  const sccDeltaPct = latestScc !== null && previousScc !== null && previousScc > 0
    ? round(((latestScc - previousScc) / previousScc) * 100, 1)
    : null;

  const latestAnimalScc = new Map<string, { animalId: string; somaticCellsPerMl: number; sampledAt: string }>();
  for (const sample of confirmedSamples) {
    if (!sample.animalId || typeof sample.somaticCellsPerMl !== 'number') continue;
    if (!latestAnimalScc.has(sample.animalId)) {
      latestAnimalScc.set(sample.animalId, {
        animalId: sample.animalId,
        somaticCellsPerMl: sample.somaticCellsPerMl,
        sampledAt: sample.sampledAt,
      });
    }
  }
  const highSccAnimals = [...latestAnimalScc.values()]
    .filter((item) => item.somaticCellsPerMl >= 200_000)
    .sort((a, b) => b.somaticCellsPerMl - a.somaticCellsPerMl);

  const positiveInhibitorsCount = confirmedSamples.filter((sample) => sample.inhibitorsStatus === 'positive').length;

  return {
    averageDaysInMilk,
    freshCowsCount,
    midLactationCount,
    extendedLactationCows,
    dryCowsCount,
    litersPerCowPerDay,
    fatToProteinRatio,
    fatProteinBand,
    latestScc,
    sccDeltaPct,
    highSccAnimals,
    positiveInhibitorsCount,
  };
}
