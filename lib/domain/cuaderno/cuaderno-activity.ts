export const CUADERNO_ACTIVITY_TYPES = [
  'grazing',
  'sector_change',
  'mowing',
  'inspection',
  'note',
  'incident',
] as const;

export type CuadernoActivityType = (typeof CUADERNO_ACTIVITY_TYPES)[number];

export const DAIRY_CUADERNO_ACTIVITY_TYPES = [
  'milking',
  'milk_discard',
  'milk_separation',
  'tank_cleaning',
  'quality_sample',
  'pickup',
  'udder_observation',
  'processing',
  'other',
] as const;

export type DairyCuadernoActivityType = (typeof DAIRY_CUADERNO_ACTIVITY_TYPES)[number];

export const CUADERNO_INCIDENT_CATEGORIES = [
  'broken_fence',
  'no_water',
  'animal_out',
  'poor_ground',
  'other',
] as const;

export type CuadernoIncidentCategory = (typeof CUADERNO_INCIDENT_CATEGORIES)[number];
export type CuadernoActivityPriority = 'low' | 'medium' | 'high' | 'urgent';

export type CuadernoActivityInput = {
  farmId: string;
  operationalUnitId: string;
  activityType: string;
  activityDate: string;
  pastureId?: string | null;
  sectorId?: string | null;
  lotId?: string | null;
  notes?: string | null;
  incidentCategory?: string | null;
  priority?: string | null;
  dueDate?: string | null;
  createTask?: boolean;
};

export type ValidatedCuadernoActivityInput = {
  farmId: string;
  operationalUnitId: string;
  activityType: CuadernoActivityType;
  activityDate: string;
  pastureId: string | null;
  sectorId: string | null;
  lotId: string | null;
  notes: string | null;
  incidentCategory: CuadernoIncidentCategory | null;
  priority: CuadernoActivityPriority;
  dueDate: string | null;
  createTask: boolean;
};

const PRIORITIES: CuadernoActivityPriority[] = ['low', 'medium', 'high', 'urgent'];

function clean(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized || null;
}

function isDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

export function validateCuadernoActivityInput(input: CuadernoActivityInput): ValidatedCuadernoActivityInput {
  const farmId = clean(input.farmId);
  if (!farmId) throw new Error('farm_required');
  const operationalUnitId = clean(input.operationalUnitId);
  if (!operationalUnitId) throw new Error('operational_unit_required');

  const activityType = clean(input.activityType);
  if (!activityType || !CUADERNO_ACTIVITY_TYPES.includes(activityType as CuadernoActivityType)) {
    throw new Error('activity_type_invalid');
  }

  const activityDate = clean(input.activityDate);
  if (!isDate(activityDate)) throw new Error('activity_date_invalid');

  const priority = clean(input.priority) ?? 'medium';
  if (!PRIORITIES.includes(priority as CuadernoActivityPriority)) throw new Error('activity_priority_invalid');

  const incidentCategory = clean(input.incidentCategory);
  if (activityType === 'incident' && !incidentCategory) throw new Error('incident_category_required');
  if (incidentCategory && !CUADERNO_INCIDENT_CATEGORIES.includes(incidentCategory as CuadernoIncidentCategory)) {
    throw new Error('incident_category_invalid');
  }

  const dueDate = clean(input.dueDate);
  if (dueDate && !isDate(dueDate)) throw new Error('due_date_invalid');
  if (dueDate && dueDate < activityDate) throw new Error('due_date_before_activity');
  const createTask = Boolean(input.createTask);
  if (createTask && activityType !== 'incident') throw new Error('activity_task_only_for_incidents');

  return {
    farmId,
    operationalUnitId,
    activityType: activityType as CuadernoActivityType,
    activityDate,
    pastureId: clean(input.pastureId),
    sectorId: clean(input.sectorId),
    lotId: clean(input.lotId),
    notes: clean(input.notes),
    incidentCategory: incidentCategory as CuadernoIncidentCategory | null,
    priority: priority as CuadernoActivityPriority,
    dueDate,
    createTask,
  };
}
