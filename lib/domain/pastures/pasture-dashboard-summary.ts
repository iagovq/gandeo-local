import type { GrazingOccupation, FieldActivity } from '@/lib/domain/operations/operations.types';
import type { Pasture, PastureRotation } from '@/lib/domain/pastures/pasture.types';

type SummaryPasture = Pick<Pasture, 'id' | 'name' | 'areaHectares' | 'currentLotId' | 'currentLotName' | 'pastureStatus'>;
type SummaryRotation = Pick<PastureRotation, 'id' | 'pastureId' | 'lotId' | 'lotName' | 'startDate' | 'endDate'>;

export type PastureRestState = 'occupied' | 'recently_grazed' | 'recovering' | 'ready' | 'unknown';

export type PastureRestStatus = {
  pastureId: string;
  state: PastureRestState;
  grazingDays: number | null;
  restDays: number | null;
  lastGrazingEndedAt: string | null;
  lotName: string | null;
};

export type PastureDashboardOperation = {
  id: string;
  source: 'field_activity' | 'grazing_occupation';
  operationalUnitId: string;
  activityType: FieldActivity['activityType'] | null;
  occupationKind: GrazingOccupation['occupationKind'] | null;
  sectorId: string | null;
  sectorName: string | null;
  lotId: string | null;
  lotName: string | null;
  date: string | null;
  endDate: string | null;
  status: FieldActivity['status'] | GrazingOccupation['status'];
  areaHectares: string | null;
  overdue: boolean;
};

export type PastureDashboardRotation = {
  id: string;
  pastureId: string;
  pastureName: string | null;
  pastureAreaHectares: string | null;
  lotId: string;
  lotName: string | null;
  startDate: string;
  endDate: string | null;
  current: boolean;
  daysActive: number | null;
};

export type PastureDashboardSummary = {
  operations: {
    upcoming: PastureDashboardOperation[];
    recent: PastureDashboardOperation[];
    counts: {
      upcoming: number;
      pending: number;
      active: number;
      completed: number;
    };
  };
  rotations: {
    active: PastureDashboardRotation[];
    recent: PastureDashboardRotation[];
    counts: {
      active: number;
      withoutCurrentLot: number;
      resting: number;
    };
  };
  restTracker: PastureRestStatus[];
};

type BuildSummaryInput = {
  fieldActivities: FieldActivity[];
  grazingOccupations: GrazingOccupation[];
  pastures: SummaryPasture[];
  rotations: SummaryRotation[];
  referenceDate?: string;
  restTargetDays?: number;
};

function dateOnly(value: string | null | undefined) {
  return value ? value.slice(0, 10) : null;
}

function daysBetween(startDate: string, endDate: string) {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.max(0, Math.floor((end - start) / (1000 * 60 * 60 * 24)));
}

function timestampDate(value: string | null | undefined) {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function restState(restDays: number | null, occupied: boolean, restTargetDays: number) {
  if (occupied) return 'occupied' as const;
  if (restDays == null) return 'unknown' as const;
  if (restDays <= 15) return 'recently_grazed' as const;
  if (restDays < restTargetDays) return 'recovering' as const;
  return 'ready' as const;
}

function manualRestState(status: Pasture['pastureStatus']) {
  if (status === 'grazing') return 'occupied' as const;
  if (status === 'resting') return 'recovering' as const;
  if (status === 'available') return 'ready' as const;
  return null;
}

export function buildPastureRestTracker({
  pastures,
  grazingOccupations,
  referenceDate = new Date().toISOString(),
  restTargetDays = 35,
}: {
  pastures: readonly Pick<Pasture, 'id' | 'currentLotId' | 'currentLotName' | 'pastureStatus'>[];
  grazingOccupations: readonly GrazingOccupation[];
  referenceDate?: string;
  restTargetDays?: number;
}): PastureRestStatus[] {
  const referenceTimestamp = timestampDate(referenceDate) ?? Date.now();
  const occupationsByPasture = new Map<string, GrazingOccupation[]>();
  for (const occupation of grazingOccupations) {
    if (!occupation.pastureId) continue;
    const current = occupationsByPasture.get(occupation.pastureId) ?? [];
    current.push(occupation);
    occupationsByPasture.set(occupation.pastureId, current);
  }

  return pastures.map((pasture) => {
    const occupations = [...(occupationsByPasture.get(pasture.id) ?? [])].sort((left, right) => timestampDate(right.startedAt)! - timestampDate(left.startedAt)!);
    const activeOccupation = occupations.find((occupation) => occupation.status === 'active' && occupation.endedAt == null);
    const lastEndedOccupation = occupations
      .filter((occupation) => occupation.endedAt != null)
      .sort((left, right) => timestampDate(right.endedAt)! - timestampDate(left.endedAt)!)[0];
    const activeStart = timestampDate(activeOccupation?.startedAt);
    const endedAt = timestampDate(lastEndedOccupation?.endedAt);
    const grazingDays = activeStart == null ? null : Math.max(0, Math.floor((referenceTimestamp - activeStart) / 86_400_000));
    const restDays = endedAt == null ? null : Math.max(0, Math.floor((referenceTimestamp - endedAt) / 86_400_000));
    const occupied = Boolean(activeOccupation || pasture.currentLotId || pasture.pastureStatus === 'grazing');
    return {
      pastureId: pasture.id,
      state: occupied
        ? 'occupied' as const
        : manualRestState(pasture.pastureStatus) ?? restState(restDays, false, Math.max(16, restTargetDays)),
      grazingDays,
      restDays,
      lastGrazingEndedAt: lastEndedOccupation?.endedAt ?? null,
      lotName: activeOccupation?.lotName ?? pasture.currentLotName ?? null,
    };
  });
}

function sortDescending(left: { date: string | null }, right: { date: string | null }) {
  return (right.date ?? '').localeCompare(left.date ?? '');
}

function sortAscending(left: { date: string | null }, right: { date: string | null }) {
  return (left.date ?? '9999-99-99').localeCompare(right.date ?? '9999-99-99');
}

function fieldActivityItem(activity: FieldActivity, referenceDate: string): PastureDashboardOperation {
  const date = activity.plannedDate ?? activity.completedDate;
  const pending = activity.status === 'planned' || activity.status === 'in_progress';
  return {
    id: activity.id,
    source: 'field_activity',
    operationalUnitId: activity.operationalUnitId,
    activityType: activity.activityType,
    occupationKind: null,
    sectorId: activity.sectorId ?? activity.mowing?.sectorId ?? null,
    sectorName: null,
    lotId: activity.lotId,
    lotName: null,
    date,
    endDate: activity.completedDate,
    status: activity.status,
    areaHectares: activity.mowing?.areaHectares ?? null,
    overdue: Boolean(date && date < referenceDate && pending),
  };
}

function grazingOccupationItem(occupation: GrazingOccupation, referenceDate: string): PastureDashboardOperation {
  const date = dateOnly(occupation.startedAt);
  return {
    id: occupation.id,
    source: 'grazing_occupation',
    operationalUnitId: occupation.operationalUnitId,
    activityType: null,
    occupationKind: occupation.occupationKind,
    sectorId: occupation.sectorId,
    sectorName: occupation.sectorName,
    lotId: occupation.lotId,
    lotName: occupation.lotName,
    date,
    endDate: dateOnly(occupation.endedAt),
    status: occupation.status,
    areaHectares: occupation.areaHectares,
    overdue: Boolean(date && date < referenceDate && occupation.status === 'planned'),
  };
}

function isPending(item: PastureDashboardOperation) {
  return item.status === 'planned' || item.status === 'in_progress';
}

function isUpcoming(item: PastureDashboardOperation, referenceDate: string) {
  return Boolean(item.date && item.date >= referenceDate && isPending(item));
}

function mapRotation(rotation: SummaryRotation, pasturesById: Map<string, SummaryPasture>, referenceDate: string): PastureDashboardRotation {
  const pasture = pasturesById.get(rotation.pastureId);
  return {
    id: rotation.id,
    pastureId: rotation.pastureId,
    pastureName: pasture?.name ?? null,
    pastureAreaHectares: pasture?.areaHectares ?? null,
    lotId: rotation.lotId,
    lotName: rotation.lotName ?? pasture?.currentLotName ?? null,
    startDate: rotation.startDate,
    endDate: rotation.endDate,
    current: rotation.endDate === null,
    daysActive: rotation.endDate === null ? daysBetween(rotation.startDate, referenceDate) : null,
  };
}

export function buildPastureDashboardSummary({
  fieldActivities,
  grazingOccupations,
  pastures,
  rotations,
  referenceDate = new Date().toISOString().slice(0, 10),
  restTargetDays = 35,
}: BuildSummaryInput): PastureDashboardSummary {
  const operations = [...fieldActivities.map((activity) => fieldActivityItem(activity, referenceDate)), ...grazingOccupations.map((occupation) => grazingOccupationItem(occupation, referenceDate))];
  const upcoming = operations.filter((item) => isUpcoming(item, referenceDate)).sort(sortAscending);
  const recent = operations.filter((item) => !isUpcoming(item, referenceDate)).sort(sortDescending);
  const pastureById = new Map(pastures.map((pasture) => [pasture.id, pasture]));
  const rotationItems = rotations.map((rotation) => mapRotation(rotation, pastureById, referenceDate));
  const active = rotationItems.filter((rotation) => rotation.current).sort((left, right) => left.startDate.localeCompare(right.startDate));
  const recentRotations = [...rotationItems].sort((left, right) => right.startDate.localeCompare(left.startDate));
  const restTracker = buildPastureRestTracker({ pastures, grazingOccupations, referenceDate, restTargetDays });

  return {
    operations: {
      upcoming,
      recent,
      counts: {
        upcoming: upcoming.length,
        pending: operations.filter(isPending).length,
        active: operations.filter((item) => item.status === 'active' || item.status === 'in_progress').length,
        completed: operations.filter((item) => item.status === 'completed').length,
      },
    },
    rotations: {
      active,
      recent: recentRotations,
      counts: {
        active: active.length,
        withoutCurrentLot: pastures.filter((pasture) => pasture.currentLotId === null).length,
        resting: pastures.filter((pasture) => pasture.pastureStatus === 'resting').length,
      },
    },
    restTracker,
  };
}
