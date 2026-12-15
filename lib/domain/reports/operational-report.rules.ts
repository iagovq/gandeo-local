import { z } from 'zod';
import type { OperationalReportField, OperationalReportSource } from './operational-report.types';

export const operationalReportFieldCatalog: Record<OperationalReportSource, OperationalReportField[]> = {
  animals: [
    { id: 'earTag', type: 'text' }, { id: 'name', type: 'text' }, { id: 'sex', type: 'text' },
    { id: 'breed', type: 'text' }, { id: 'birthDate', type: 'date' }, { id: 'ageMonths', type: 'number' },
    { id: 'status', type: 'text' }, { id: 'lot', type: 'text' }, { id: 'lastCalving', type: 'date' },
    { id: 'lastMating', type: 'date' }, { id: 'sire', type: 'text' }, { id: 'matingStatus', type: 'text' },
    { id: 'expectedCalving', type: 'date' }, { id: 'daysToCalving', type: 'number' },
    { id: 'calvingMonth', type: 'text' }, { id: 'needsMatingReview', type: 'boolean' },
    { id: 'pregnancyConfirmed', type: 'boolean' }, { id: 'pregnancyResult', type: 'text' },
    { id: 'predictionBasis', type: 'text' }, { id: 'birthCount', type: 'number' },
    { id: 'liveCalves', type: 'number' }, { id: 'stillbornCalves', type: 'number' },
    { id: 'difficultBirths', type: 'number' }, { id: 'meanIntercalvingDays', type: 'number' },
    { id: 'lastTreatment', type: 'date' }, { id: 'treatmentCount', type: 'number' },
    { id: 'lastWeight', type: 'number' }, { id: 'lastWeightDate', type: 'date' },
    { id: 'income', type: 'number' }, { id: 'expenses', type: 'number' }, { id: 'margin', type: 'number' },
    { id: 'transactionCount', type: 'number' }, { id: 'tgsLimitDate', type: 'date' },
    { id: 'daysToTgsLimit', type: 'number' }, { id: 'tgsAgeWindow', type: 'text' },
  ],
  breeding: [
    { id: 'animal', type: 'text' }, { id: 'eventDate', type: 'date' }, { id: 'method', type: 'text' },
    { id: 'status', type: 'text' }, { id: 'sire', type: 'text' }, { id: 'sireBreed', type: 'text' },
    { id: 'expectedCalving', type: 'date' }, { id: 'daysToCalving', type: 'number' }, { id: 'notes', type: 'text' },
  ],
  treatments: [
    { id: 'animal', type: 'text' }, { id: 'treatmentDate', type: 'date' }, { id: 'type', type: 'text' },
    { id: 'description', type: 'text' }, { id: 'medication', type: 'text' }, { id: 'dosage', type: 'text' },
    { id: 'status', type: 'text' }, { id: 'withdrawalEndDate', type: 'date' }, { id: 'administeredBy', type: 'text' },
  ],
  weights: [
    { id: 'animal', type: 'text' }, { id: 'weightDate', type: 'date' }, { id: 'weightKg', type: 'number' },
    { id: 'source', type: 'text' }, { id: 'previousWeight', type: 'number' },
    { id: 'previousWeightDate', type: 'date' }, { id: 'intervalDays', type: 'number' },
    { id: 'gainKg', type: 'number' }, { id: 'dailyGain', type: 'number' },
    { id: 'dailyGainFromFirst', type: 'number' }, { id: 'estimatedInterval', type: 'boolean' },
    { id: 'notes', type: 'text' },
  ],
  economy: [
    { id: 'date', type: 'date' }, { id: 'type', type: 'text' }, { id: 'status', type: 'text' },
    { id: 'description', type: 'text' }, { id: 'category', type: 'text' }, { id: 'contact', type: 'text' },
    { id: 'amount', type: 'number' }, { id: 'currency', type: 'text' },
  ],
  grazing: [
    { id: 'pasture', type: 'text' }, { id: 'unit', type: 'text' }, { id: 'sector', type: 'text' },
    { id: 'lot', type: 'text' }, { id: 'startedAt', type: 'date' }, { id: 'endedAt', type: 'date' },
    { id: 'status', type: 'text' }, { id: 'occupationKind', type: 'text' }, { id: 'durationDays', type: 'number' },
    { id: 'animalCount', type: 'number' }, { id: 'animalDays', type: 'number' }, { id: 'animalDaysPerHectare', type: 'number' },
    { id: 'areaHectares', type: 'number' }, { id: 'notes', type: 'text' },
  ],
  lot_history: [
    { id: 'animal', type: 'text' }, { id: 'lot', type: 'text' }, { id: 'startedAt', type: 'date' },
    { id: 'endedAt', type: 'date' }, { id: 'status', type: 'text' },
  ],
  documents: [
    { id: 'title', type: 'text' }, { id: 'type', type: 'text' }, { id: 'status', type: 'text' },
    { id: 'date', type: 'date' }, { id: 'supplier', type: 'text' }, { id: 'customer', type: 'text' },
    { id: 'invoiceNumber', type: 'text' }, { id: 'amount', type: 'number' }, { id: 'currency', type: 'text' },
  ],
};

export const operationalReportConfigSchema = z.object({
  title: z.string().trim().min(1).max(100),
  source: z.enum(['animals', 'breeding', 'treatments', 'weights', 'economy', 'documents', 'grazing', 'lot_history']),
  columns: z.array(z.string().min(1).max(48)).min(1).max(16),
  filters: z.array(z.object({
    field: z.string().min(1).max(48),
    operator: z.enum(['equals', 'contains', 'before', 'after', 'empty', 'not_empty']),
    value: z.string().max(120).optional(),
  }).strict()).max(5),
  sortField: z.string().min(1).max(48).optional(),
  sortDirection: z.enum(['asc', 'desc']),
  groupField: z.string().min(1).max(48).optional(),
  display: z.enum(['table', 'bar']),
}).strict();

export function validateOperationalReportConfig(input: unknown) {
  const config = operationalReportConfigSchema.parse(input);
  const fieldCatalog = operationalReportFieldCatalog[config.source];
  const allowedFields = new Set(fieldCatalog.map((field) => field.id));
  const fieldMap = new Map(fieldCatalog.map((field) => [field.id, field]));

  if (new Set(config.columns).size !== config.columns.length || config.columns.some((field) => !allowedFields.has(field))) {
    throw new Error('operational_report_invalid_columns');
  }
  if (config.sortField && !allowedFields.has(config.sortField)) throw new Error('operational_report_invalid_sort');
  if (config.groupField && !allowedFields.has(config.groupField)) throw new Error('operational_report_invalid_group');
  if (config.display === 'bar' && !config.groupField) throw new Error('operational_report_chart_group_required');

  for (const filter of config.filters) {
    const field = fieldMap.get(filter.field);
    if (!field) throw new Error('operational_report_invalid_filter');
    if ((filter.operator === 'before' || filter.operator === 'after') && field.type !== 'date' && field.type !== 'number') {
      throw new Error('operational_report_invalid_filter_operator');
    }
  }

  return config;
}

export function applyOperationalReportFilters<T extends Record<string, unknown>>(
  rows: T[],
  filters: Array<{ field: string; operator: string; value?: string }>,
) {
  return rows.filter((row) => filters.every((filter) => {
    const raw = row[filter.field];
    if (filter.operator === 'empty') return raw == null || raw === '';
    if (filter.operator === 'not_empty') return raw != null && raw !== '';
    if (raw == null) return false;
    const left = String(raw).toLocaleLowerCase();
    const right = (filter.value ?? '').trim().toLocaleLowerCase();
    if (filter.operator === 'equals') return left === right;
    if (filter.operator === 'contains') return left.includes(right);
    if (filter.operator === 'before') {
      if (typeof raw === 'number') return raw < Number(filter.value);
      return String(raw) < (filter.value ?? '');
    }
    if (filter.operator === 'after') {
      if (typeof raw === 'number') return raw > Number(filter.value);
      return String(raw) > (filter.value ?? '');
    }
    return false;
  }));
}

export function getOperationalReportTemplate(template: 'reproductive_status' | 'calf_deadlines' | 'growth' | 'maternal_history' | 'grazing_history' | 'lot_history') {
  if (template === 'grazing_history') return {
    title: 'Historial de pastoreo', source: 'grazing',
    columns: ['pasture', 'unit', 'lot', 'startedAt', 'endedAt', 'durationDays', 'animalCount', 'animalDays', 'animalDaysPerHectare'],
    filters: [{ field: 'occupationKind', operator: 'equals', value: 'grazing' }],
    sortField: 'startedAt', sortDirection: 'desc', display: 'table',
  } as const;
  if (template === 'lot_history') return {
    title: 'Historial de lotes', source: 'lot_history',
    columns: ['animal', 'lot', 'startedAt', 'endedAt', 'status'], filters: [],
    sortField: 'animal', sortDirection: 'asc', groupField: 'animal', display: 'table',
  } as const;
  if (template === 'growth') return {
    title: 'Peso y crecimiento', source: 'weights',
    columns: ['animal', 'weightDate', 'weightKg', 'previousWeight', 'intervalDays', 'dailyGain', 'dailyGainFromFirst', 'estimatedInterval'],
    filters: [], sortField: 'animal', sortDirection: 'asc', groupField: 'animal', display: 'table',
  } as const;
  if (template === 'maternal_history') return {
    title: 'Historial por madre', source: 'animals',
    columns: ['earTag', 'name', 'birthCount', 'liveCalves', 'stillbornCalves', 'difficultBirths', 'meanIntercalvingDays', 'lastCalving'],
    filters: [{ field: 'sex', operator: 'equals', value: 'female' }, { field: 'birthCount', operator: 'after', value: '0' }],
    sortField: 'earTag', sortDirection: 'asc', display: 'table',
  } as const;
  if (template === 'reproductive_status') {
    return {
      title: 'Estado reproductivo',
      source: 'animals',
      columns: ['earTag', 'birthDate', 'lastCalving', 'lastMating', 'sire', 'expectedCalving', 'daysToCalving', 'needsMatingReview'],
      filters: [
        { field: 'sex', operator: 'equals', value: 'female' },
        { field: 'status', operator: 'equals', value: 'active' },
      ],
      sortField: 'expectedCalving',
      sortDirection: 'asc',
      groupField: 'calvingMonth',
      display: 'table',
    } as const;
  }
  return {
    title: 'Plazos de terneros',
    source: 'animals',
    columns: ['earTag', 'birthDate', 'ageMonths', 'tgsLimitDate', 'daysToTgsLimit', 'tgsAgeWindow'],
    filters: [
      { field: 'status', operator: 'equals', value: 'active' },
      { field: 'birthDate', operator: 'not_empty' },
      { field: 'ageMonths', operator: 'before', value: '13' },
    ],
    sortField: 'daysToTgsLimit',
    sortDirection: 'asc',
    groupField: 'tgsAgeWindow',
    display: 'table',
  } as const;
}
