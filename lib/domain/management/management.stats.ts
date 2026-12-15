import type {
  ManagementAnimalStats,
  ManagementAnnualStats,
  ManagementAttention,
  ManagementFeedLine,
  ManagementLotSnapshot,
  ManagementPossibleSire,
  ManagementSourceData,
  ManagementTimelineEntry,
} from './management.types';
import type { FeedProductCategory } from '@/lib/domain/feed/feed.types';

const DAY_MS = 86_400_000;
const SILAGE_CATEGORIES = new Set<FeedProductCategory>(['grass_silage', 'corn_silage']);
const NON_PASTURE_FEED_CATEGORIES = new Set<FeedProductCategory>([
  'hay',
  'grass_silage',
  'corn_silage',
  'concentrate',
  'mineral',
  'supplement',
  'other',
]);

function dateValue(value: string) {
  return new Date(`${value}T00:00:00.000Z`).getTime();
}

export function addDays(value: string, days: number) {
  const date = new Date(dateValue(value));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function previousDate(value: string) {
  return addDays(value, -1);
}

export function daysBetween(startDate: string, endExclusive: string) {
  return Math.max(0, Math.round((dateValue(endExclusive) - dateValue(startDate)) / DAY_MS));
}

function yearStart(year: number) {
  return `${year}-01-01`;
}

function nextYearStart(year: number) {
  return `${year + 1}-01-01`;
}

function clampStart(value: string, start: string) {
  return value > start ? value : start;
}


function hasMembershipOnDate(
  membership: { joinedDate: string; leftDateExclusive: string | null },
  date: string,
) {
  return membership.joinedDate <= date && (!membership.leftDateExclusive || date < membership.leftDateExclusive);
}

function coversInclusive(
  startDate: string,
  endDate: string | null,
  date: string,
) {
  return startDate <= date && (!endDate || date <= endDate);
}

function overlapsInclusive(
  startDate: string,
  endDate: string | null,
  rangeStart: string,
  rangeEndExclusive: string,
) {
  const end = endDate ? addDays(endDate, 1) : rangeEndExclusive;
  return startDate < rangeEndExclusive && end > rangeStart;
}

function overlapForTimeline(
  startDate: string,
  endDate: string | null,
  rangeStart: string,
  rangeEndExclusive: string,
) {
  if (!overlapsInclusive(startDate, endDate, rangeStart, rangeEndExclusive)) return null;
  const start = clampStart(startDate, rangeStart);
  const inclusiveEnd = endDate ?? previousDate(rangeEndExclusive);
  const end = inclusiveEnd < previousDate(rangeEndExclusive) ? inclusiveEnd : previousDate(rangeEndExclusive);
  return { startDate: start, endDate: end };
}

function membershipTimelineRange(
  joinedDate: string,
  leftDateExclusive: string | null,
  rangeStart: string,
  rangeEndExclusive: string,
) {
  const endExclusive = leftDateExclusive ?? rangeEndExclusive;
  if (joinedDate >= rangeEndExclusive || endExclusive <= rangeStart) return null;
  const start = clampStart(joinedDate, rangeStart);
  const end = endExclusive < rangeEndExclusive ? previousDate(endExclusive) : previousDate(rangeEndExclusive);
  return { startDate: start, endDate: end };
}


function normalizeCost(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function buildUnitCosts(source: ManagementSourceData) {
  const totals = new Map<string, { quantity: number; cost: number; latestDate: string }>();
  for (const movement of source.feedMovements) {
    if (movement.type === 'out' || movement.quantityKg <= 0) continue;
    const unitCost = movement.unitCostEur ?? (
      movement.transactionTotalEur != null ? movement.transactionTotalEur / movement.quantityKg : null
    );
    if (unitCost == null || !Number.isFinite(unitCost) || unitCost < 0) continue;
    const current = totals.get(movement.productId);
    if (!current || movement.movementDate >= current.latestDate) {
      totals.set(movement.productId, {
        quantity: movement.quantityKg,
        cost: unitCost,
        latestDate: movement.movementDate,
      });
    }
  }
  return new Map([...totals].map(([productId, value]) => [productId, value.cost]));
}

function getLineDailyQuantity(line: ManagementFeedLine, assignmentStartDate: string, date: string) {
  if (line.quantityKgPerDay == null || line.quantityKgPerDay <= 0) return 0;
  if (line.frequency === 'as_needed') return 0;
  if (line.frequency === 'one_off' && date !== assignmentStartDate) return 0;
  if (line.frequency === 'weekly') return line.quantityKgPerDay / 7;
  return line.quantityKgPerDay;
}

function planLineDescription(lines: ManagementFeedLine[]) {
  const categories = [...new Set(lines.map((line) => line.category))];
  return categories.join(', ');
}

function getActiveFeedLines(input: {
  source: ManagementSourceData;
  animalId: string;
  lotIds: string[];
  date: string;
}) {
  const { source, animalId, lotIds, date } = input;
  const plansById = new Map(source.feedPlans.map((plan) => [plan.id, plan]));
  const lines: Array<{ line: ManagementFeedLine; assignmentStartDate: string; lotId: string | null }> = [];

  for (const assignment of source.lotFeedAssignments) {
    if (!lotIds.includes(assignment.lotId) || !coversInclusive(assignment.startDate, assignment.endDate, date)) continue;
    const plan = plansById.get(assignment.feedPlanId);
    if (!plan) continue;
    for (const line of plan.lines) {
      lines.push({ line, assignmentStartDate: assignment.startDate, lotId: assignment.lotId });
    }
  }

  for (const assignment of source.animalFeedAssignments) {
    if (assignment.animalId !== animalId || !coversInclusive(assignment.startDate, assignment.endDate, date)) continue;
    const plan = plansById.get(assignment.feedPlanId);
    if (!plan) continue;
    for (const line of plan.lines) {
      lines.push({ line, assignmentStartDate: assignment.startDate, lotId: null });
    }
  }

  const overrides = source.feedOverrides.filter((override) =>
    override.animalId === animalId && coversInclusive(override.startDate, override.endDate, date));
  const overriddenProductIds = new Set(overrides.map((override) => override.productId));
  const filteredLines = lines.filter(({ line }) => !overriddenProductIds.has(line.productId));

  return {
    lines: filteredLines,
    overrides,
    records: source.feedRecords.filter((record) => record.animalId === animalId && record.recordDate === date),
  };
}

function getActiveLotIds(source: ManagementSourceData, animalId: string, date: string) {
  return source.memberships
    .filter((membership) => membership.animalId === animalId && hasMembershipOnDate(membership, date))
    .map((membership) => membership.lotId);
}

function buildTimeline(
  source: ManagementSourceData,
  animalId: string,
  rangeStart: string,
  rangeEndExclusive: string,
) {
  const lotsById = new Map(source.lots.map((lot) => [lot.id, lot]));
  const entries: ManagementTimelineEntry[] = [];
  const memberships = source.memberships.filter((membership) => membership.animalId === animalId);

  for (const membership of memberships) {
    const range = membershipTimelineRange(
      membership.joinedDate,
      membership.leftDateExclusive,
      rangeStart,
      rangeEndExclusive,
    );
    const lot = lotsById.get(membership.lotId);
    if (!range || !lot) continue;
    entries.push({
      id: `lot:${membership.id}`,
      type: 'lot',
      startDate: range.startDate,
      endDate: range.endDate,
      title: lot.name,
      detail: `Grupo ${lot.purpose}`,
      certainty: null,
    });

    for (const rotation of source.rotations.filter((item) => item.lotId === lot.id)) {
      const rotationRange = overlapForTimeline(rotation.startDate, rotation.endDate, range.startDate, addDays(range.endDate, 1));
      if (!rotationRange) continue;
      entries.push({
        id: `pasture:${rotation.id}:${membership.id}`,
        type: 'pasture',
        startDate: rotationRange.startDate,
        endDate: rotationRange.endDate,
        title: rotation.pastureName,
        detail: `Parcela · ${lot.name}`,
        certainty: null,
      });
    }

    for (const assignment of source.lotFeedAssignments.filter((item) => item.lotId === lot.id)) {
      const assignmentRange = overlapForTimeline(assignment.startDate, assignment.endDate, range.startDate, addDays(range.endDate, 1));
      const plan = source.feedPlans.find((item) => item.id === assignment.feedPlanId);
      if (!assignmentRange || !plan) continue;
      entries.push({
        id: `feed:lot:${assignment.lotId}:${assignment.feedPlanId}:${assignment.startDate}:${membership.id}`,
        type: 'feed',
        startDate: assignmentRange.startDate,
        endDate: assignmentRange.endDate,
        title: plan.name,
        detail: planLineDescription(plan.lines),
        certainty: null,
      });
    }

    for (const exposure of source.exposures.filter((item) => item.lotId === lot.id)) {
      const exposureRange = overlapForTimeline(exposure.startDate, exposure.endDate, range.startDate, addDays(range.endDate, 1));
      if (!exposureRange) continue;
      entries.push({
        id: `sire:${exposure.id}:${membership.id}`,
        type: 'sire',
        startDate: exposureRange.startDate,
        endDate: exposureRange.endDate,
        title: exposure.sireLabel,
        detail: exposure.notes,
        certainty: exposure.certainty,
      });
    }
  }

  for (const assignment of source.animalFeedAssignments.filter((item) => item.animalId === animalId)) {
    const range = overlapForTimeline(assignment.startDate, assignment.endDate, rangeStart, rangeEndExclusive);
    const plan = source.feedPlans.find((item) => item.id === assignment.feedPlanId);
    if (!range || !plan) continue;
    entries.push({
      id: `feed:animal:${assignment.animalId}:${assignment.feedPlanId}:${assignment.startDate}`,
      type: 'feed',
      startDate: range.startDate,
      endDate: range.endDate,
      title: plan.name,
      detail: planLineDescription(plan.lines),
      certainty: null,
    });
  }

  for (const override of source.feedOverrides.filter((item) => item.animalId === animalId)) {
    const range = overlapForTimeline(override.startDate, override.endDate, rangeStart, rangeEndExclusive);
    if (!range) continue;
    entries.push({
      id: `feed:override:${override.animalId}:${override.productId}:${override.startDate}`,
      type: 'feed',
      startDate: range.startDate,
      endDate: range.endDate,
      title: override.productName,
      detail: 'Excepción individual',
      certainty: null,
    });
  }

  for (const record of source.feedRecords.filter((item) => item.animalId === animalId && item.recordDate >= rangeStart && item.recordDate < rangeEndExclusive)) {
    entries.push({
      id: `feed:record:${record.animalId}:${record.recordDate}:${record.productId ?? 'unknown'}`,
      type: 'feed',
      startDate: record.recordDate,
      endDate: record.recordDate,
      title: record.productName ?? 'Alimentación registrada',
      detail: 'Registro puntual',
      certainty: null,
    });
  }

  return entries.sort((a, b) => b.startDate.localeCompare(a.startDate) || a.title.localeCompare(b.title));
}

export function buildManagementAnimalStats(
  source: ManagementSourceData,
  animalId: string,
  year: number,
): ManagementAnimalStats {
  const rangeStart = yearStart(year);
  const rangeEndExclusive = nextYearStart(year);
  const animal = source.animals.find((item) => item.id === animalId);
  const lotsById = new Map(source.lots.map((lot) => [lot.id, lot]));
  const unitCosts = buildUnitCosts(source);
  const counters = {
    daysObserved: 0,
    daysPasture: 0,
    daysPastureOnly: 0,
    daysSilo: 0,
    daysHay: 0,
    daysConcentrate: 0,
    daysOtherFeed: 0,
    estimatedFeedCostEur: 0,
  };
  const possibleSires = new Map<string, ManagementPossibleSire>();

  for (let date = rangeStart; date < rangeEndExclusive; date = addDays(date, 1)) {
    const lotIds = getActiveLotIds(source, animalId, date);
    const activeLots = lotIds.map((lotId) => lotsById.get(lotId)).filter(Boolean);
    const activeRotations = source.rotations.filter((rotation) =>
      lotIds.includes(rotation.lotId) && coversInclusive(rotation.startDate, rotation.endDate, date));
    const isPastureDay = activeLots.some((lot) => lot?.purpose === 'pasture') || activeRotations.length > 0;
    const feed = getActiveFeedLines({ source, animalId, lotIds, date });
    const categories = new Set<FeedProductCategory>();
    let dailyCost = 0;
    const animalCountByLot = new Map<string, number>();

    for (const lotId of lotIds) {
      const count = source.memberships.filter((membership) =>
        membership.lotId === lotId && hasMembershipOnDate(membership, date),
      ).length;
      animalCountByLot.set(lotId, Math.max(1, count));
    }

    for (const item of feed.lines) {
      categories.add(item.line.category);
      const quantity = getLineDailyQuantity(item.line, item.assignmentStartDate, date);
      const divisor = item.line.quantityScope === 'animal'
        ? 1
        : Math.max(1, item.lotId ? animalCountByLot.get(item.lotId) ?? 1 : 1);
      const unitCost = unitCosts.get(item.line.productId);
      if (quantity > 0 && unitCost != null) dailyCost += (quantity / divisor) * unitCost;
    }
    for (const override of feed.overrides) {
      categories.add(override.category);
      const unitCost = unitCosts.get(override.productId);
      if (unitCost != null) dailyCost += override.quantityKgPerDay * unitCost;
    }
    for (const record of feed.records) {
      if (record.category) categories.add(record.category);
    }

    if (isPastureDay || categories.size > 0) counters.daysObserved += 1;
    if (isPastureDay) counters.daysPasture += 1;
    if (isPastureDay && categories.size > 0 && [...categories].every((category) => category === 'pasture')) {
      counters.daysPastureOnly += 1;
    }
    if ([...categories].some((category) => SILAGE_CATEGORIES.has(category))) counters.daysSilo += 1;
    if (categories.has('hay')) counters.daysHay += 1;
    if (categories.has('concentrate')) counters.daysConcentrate += 1;
    if ([...categories].some((category) => NON_PASTURE_FEED_CATEGORIES.has(category) && !['hay', 'grass_silage', 'corn_silage', 'concentrate'].includes(category))) counters.daysOtherFeed += 1;
    counters.estimatedFeedCostEur += dailyCost;

    for (const exposure of source.exposures) {
      if (!lotIds.includes(exposure.lotId) || !coversInclusive(exposure.startDate, exposure.endDate, date)) continue;
      const key = `${exposure.sireId ?? exposure.sireLabel}:${exposure.startDate}`;
      possibleSires.set(key, {
        sireId: exposure.sireId,
        label: exposure.sireLabel,
        certainty: exposure.certainty,
        startDate: exposure.startDate,
        endDate: exposure.endDate,
      });
    }
  }

  const memberships = source.memberships.filter((membership) =>
    membership.animalId === animalId && hasMembershipOnDate(membership, new Date().toISOString().slice(0, 10)),
  );
  const currentLotNames = memberships
    .map((membership) => lotsById.get(membership.lotId)?.name)
    .filter((name): name is string => Boolean(name));

  return {
    animalId,
    label: animal?.name ? `${animal.earTag} · ${animal.name}` : animal?.earTag ?? animalId,
    currentLotNames,
    ...counters,
    estimatedFeedCostEur: normalizeCost(counters.estimatedFeedCostEur),
    possibleSires: [...possibleSires.values()].sort((a, b) => a.startDate.localeCompare(b.startDate)),
    timeline: buildTimeline(source, animalId, rangeStart, rangeEndExclusive),
  };
}

export function buildManagementAnnualStats(
  source: ManagementSourceData,
  year: number,
): ManagementAnnualStats {
  const stats = source.animals
    .filter((animal) => animal.status !== 'archived')
    .map((animal) => buildManagementAnimalStats(source, animal.id, year));
  return {
    year,
    animalsWithData: stats.filter((item) => item.daysObserved > 0).length,
    animalDaysObserved: stats.reduce((sum, item) => sum + item.daysObserved, 0),
    animalDaysPasture: stats.reduce((sum, item) => sum + item.daysPasture, 0),
    animalDaysPastureOnly: stats.reduce((sum, item) => sum + item.daysPastureOnly, 0),
    animalDaysSilo: stats.reduce((sum, item) => sum + item.daysSilo, 0),
    animalDaysHay: stats.reduce((sum, item) => sum + item.daysHay, 0),
    animalDaysConcentrate: stats.reduce((sum, item) => sum + item.daysConcentrate, 0),
    estimatedFeedCostEur: normalizeCost(stats.reduce((sum, item) => sum + item.estimatedFeedCostEur, 0)),
  };
}

export function buildManagementLotSnapshots(
  source: ManagementSourceData,
  date = new Date().toISOString().slice(0, 10),
): ManagementLotSnapshot[] {
  const plansById = new Map(source.feedPlans.map((plan) => [plan.id, plan]));
  return source.lots.filter((lot) => lot.status === 'active').map((lot) => {
    const animalIds = source.memberships
      .filter((membership) => membership.lotId === lot.id && hasMembershipOnDate(membership, date))
      .map((membership) => membership.animalId);
    const rotations = source.rotations
      .filter((rotation) => rotation.lotId === lot.id && coversInclusive(rotation.startDate, rotation.endDate, date))
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
    const assignments = source.lotFeedAssignments.filter((assignment) =>
      assignment.lotId === lot.id && coversInclusive(assignment.startDate, assignment.endDate, date),
    );
    const categories = [...new Set(assignments.flatMap((assignment) =>
      plansById.get(assignment.feedPlanId)?.lines.map((line) => line.category) ?? [],
    ))];
    const sireNames = [...new Set(source.exposures
      .filter((exposure) => exposure.lotId === lot.id && coversInclusive(exposure.startDate, exposure.endDate, date))
      .map((exposure) => exposure.sireLabel))];
    return {
      lot,
      animalCount: animalIds.length,
      animalIds,
      currentPastureName: rotations[0]?.pastureName ?? null,
      currentFeedPlanNames: [...new Set(assignments.map((assignment) => plansById.get(assignment.feedPlanId)?.name).filter((name): name is string => Boolean(name)))],
      currentFeedCategories: categories,
      currentSireNames: sireNames,
    };
  });
}

export function deriveManagementAttention(
  source: ManagementSourceData,
  year: number,
  stats?: ManagementAnimalStats[],
): ManagementAttention[] {
  const today = new Date().toISOString().slice(0, 10);
  const activeAnimals = source.animals.filter((animal) => animal.status === 'active');
  const locationLotIds = new Set(source.lots.filter((lot) => lot.managementFamily === 'location' && lot.status === 'active').map((lot) => lot.id));
  const withoutLocation = activeAnimals.filter((animal) => !source.memberships.some((membership) =>
    membership.animalId === animal.id && locationLotIds.has(membership.lotId) && hasMembershipOnDate(membership, today),
  )).map((animal) => animal.id);
  const activeLotIds = source.lots.filter((lot) => lot.status === 'active').map((lot) => lot.id);
  const lotsWithoutFeed = activeLotIds.filter((lotId) => {
    const hasAnimals = source.memberships.some((membership) => membership.lotId === lotId && hasMembershipOnDate(membership, today));
    if (!hasAnimals) return false;
    return !source.lotFeedAssignments.some((assignment) => assignment.lotId === lotId && coversInclusive(assignment.startDate, assignment.endDate, today));
  });
  const observed = new Set((stats ?? activeAnimals.map((animal) =>
    buildManagementAnimalStats(source, animal.id, year),
  )).filter((item) => item.daysObserved > 0).map((item) => item.animalId));
  const pending = activeAnimals.filter((animal) => !observed.has(animal.id)).map((animal) => animal.id);
  return [
    {
      kind: 'incomplete' as const,
      animalIds: withoutLocation,
      lotIds: lotsWithoutFeed,
      count: withoutLocation.length + lotsWithoutFeed.length,
      title: 'Datos de manejo incompletos',
      detail: `${withoutLocation.length} animales sin grupo físico y ${lotsWithoutFeed.length} lotes activos sin plan de alimentación vigente.`,
    },
    {
      kind: 'review' as const,
      animalIds: pending,
      lotIds: [],
      count: pending.length,
      title: 'Revisión anual pendiente',
      detail: `Animales activos sin días de pasto o alimentación registrados en ${year} - ${pending.length}.`,
    },
  ];
}
