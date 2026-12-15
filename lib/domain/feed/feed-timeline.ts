import type {
  AnimalFeedAssignment,
  AnimalFeedOverride,
  AnimalFeedRecord,
  FeedPlan,
  FeedPlanLotAssignment,
  FeedTimelineEntry,
} from '@/lib/domain/feed/feed.types';

type LotMembership = {
  animalId: string;
  lotId: string;
  joinedAt?: string | null;
  leftAt?: string | null;
};

function isDateCovered(date: string, startDate: string, endDate: string | null) {
  return date >= startDate && (endDate == null || date <= endDate);
}

function getLotAssignmentWindow(
  assignment: FeedPlanLotAssignment,
  membership: LotMembership,
) {
  const membershipStart = membership.joinedAt ?? assignment.startDate;
  const membershipEnd = membership.leftAt ?? null;

  if (membershipStart > (assignment.endDate ?? '9999-12-31')) return null;
  if (membershipEnd && membershipEnd < assignment.startDate) return null;

  const startDate = membershipStart > assignment.startDate ? membershipStart : assignment.startDate;
  const endDate = assignment.endDate && membershipEnd
    ? (assignment.endDate < membershipEnd ? assignment.endDate : membershipEnd)
    : assignment.endDate ?? membershipEnd;

  return { startDate, endDate };
}

function planLines(plan: FeedPlan | undefined) {
  return plan?.lines.length ? plan.lines : [null];
}

/**
 * Builds the read model shown in the animal file. It deliberately keeps the
 * source layer on every item so users can distinguish inherited plans from
 * individual changes and punctual applications.
 */
export function buildAnimalFeedTimeline(input: {
  animalId: string;
  plans: FeedPlan[];
  lotAssignments: FeedPlanLotAssignment[];
  memberships: LotMembership[];
  assignments: AnimalFeedAssignment[];
  overrides: AnimalFeedOverride[];
  records: AnimalFeedRecord[];
  asOf?: string;
}): FeedTimelineEntry[] {
  const asOf = input.asOf ?? new Date().toISOString().slice(0, 10);
  const planById = new Map(input.plans.map((plan) => [plan.id, plan]));
  const animalMemberships = input.memberships.filter((membership) => membership.animalId === input.animalId);
  const entries: FeedTimelineEntry[] = [];

  for (const assignment of input.lotAssignments) {
    const matchingMemberships = animalMemberships.filter((membership) => membership.lotId === assignment.lotId);

    for (const membership of matchingMemberships) {
      const window = getLotAssignmentWindow(assignment, membership);
      if (!window) continue;

      for (const line of planLines(planById.get(assignment.feedPlanId))) {
        entries.push({
          id: `${assignment.id}:${membership.joinedAt ?? 'membership'}:${line?.id ?? 'plan'}`,
          animalId: input.animalId,
          source: 'lot_assignment',
          date: window.startDate,
          endDate: window.endDate,
          title: assignment.feedPlanName ?? 'Plan de alimentación',
          productName: line?.productName ?? null,
          quantityKg: line?.quantityKgPerDay ?? null,
          quantityUnit: line?.quantityUnit ?? 'kg',
          notes: line?.notes ?? null,
          active: isDateCovered(asOf, window.startDate, window.endDate),
        });
      }
    }
  }

  for (const assignment of input.assignments.filter((item) => item.animalId === input.animalId)) {
    for (const line of planLines(planById.get(assignment.feedPlanId))) {
      entries.push({
        id: `${assignment.id}:${line?.id ?? 'plan'}`,
        animalId: input.animalId,
        source: 'animal_assignment',
        date: assignment.startDate,
        endDate: assignment.endDate,
        title: assignment.feedPlanName ?? 'Plan individual',
        productName: line?.productName ?? null,
        quantityKg: line?.quantityKgPerDay ?? null,
        quantityUnit: line?.quantityUnit ?? 'kg',
        notes: line?.notes ?? null,
        active: isDateCovered(asOf, assignment.startDate, assignment.endDate),
      });
    }
  }

  for (const override of input.overrides.filter((item) => item.animalId === input.animalId)) {
    entries.push({
      id: override.id,
      animalId: input.animalId,
      source: 'override',
      date: override.startDate,
      endDate: override.endDate,
      title: override.reason || 'Ajuste individual',
      productName: override.productName,
      quantityKg: override.quantityKgPerDay,
      quantityUnit: 'kg',
      notes: override.reason,
      active: isDateCovered(asOf, override.startDate, override.endDate),
    });
  }

  for (const record of input.records.filter((item) => item.animalId === input.animalId)) {
    entries.push({
      id: record.id,
      animalId: input.animalId,
      source: 'record',
      date: record.recordDate,
      endDate: record.recordDate,
      title: record.optionCode || 'Aplicación puntual',
      productName: record.productNameSnapshot,
      quantityKg: record.quantityKg,
      quantityUnit: 'kg',
      notes: record.notes,
      active: record.recordDate === asOf,
    });
  }

  return entries.sort((left, right) => {
    const dateOrder = right.date.localeCompare(left.date);
    return dateOrder || right.id.localeCompare(left.id);
  });
}

export function getCurrentFeedTimelineEntries(entries: FeedTimelineEntry[]) {
  return entries.filter((entry) => entry.active && entry.source !== 'record');
}
