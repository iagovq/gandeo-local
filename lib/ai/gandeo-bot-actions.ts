import { z } from 'zod';
import { animalIxpStatuses, animalSexes } from '@/lib/domain/animals/animal.types';
import { documentTypes } from '@/lib/domain/documents/document.types';

const textSchema = z.string().trim().min(1).max(2_000);
const referenceSchema = z.string().trim().min(1).max(120);
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'invalid_iso_date');

const calfSchema = z.object({
  earTag: z.string().trim().max(80).optional(),
  name: z.string().trim().max(120).optional(),
  sex: z.enum(['female', 'male', 'unknown']),
  outcome: z.enum(['live', 'stillborn']),
  weightKg: z.number().positive().max(200).optional(),
  sucklingStatus: z.enum(['alone', 'needs_help', 'not_suckling', 'unknown']).optional(),
  notes: z.string().trim().max(2_000).optional(),
});

export const gandeoBotBirthDraftSchema = z.object({
  type: z.literal('birth'),
  motherReference: referenceSchema,
  birthDate: isoDateSchema,
  birthTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  birthPlace: z.string().trim().max(160).optional(),
  deliveryDifficulty: z.enum(['unassisted', 'easy', 'difficult', 'unknown']),
  deliveryIntervention: z.enum(['none', 'assisted', 'cesarean', 'unknown']),
  veterinarianAttended: z.boolean(),
  sire: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('animal'), reference: referenceSchema }),
    z.object({ kind: z.literal('external'), name: referenceSchema }),
    z.object({ kind: z.literal('unknown') }),
  ]),
  calves: z.array(calfSchema).min(1).max(8),
  assistedBy: z.string().trim().max(160).optional(),
  complications: z.string().trim().max(2_000).optional(),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotWeightDraftSchema = z.object({
  type: z.literal('weight'),
  animalReference: referenceSchema,
  weightDate: isoDateSchema,
  weightKg: z.number().positive().max(2_000),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotAnimalNoteDraftSchema = z.object({
  type: z.literal('animal_note'),
  animalReference: referenceSchema,
  eventDate: isoDateSchema,
  note: textSchema,
}).strict();

export const gandeoBotAnimalCreateDraftSchema = z.object({
  type: z.literal('animal_create'),
  earTag: z.string().trim().min(1).max(80),
  name: z.string().trim().max(120).optional(),
  sex: z.enum(animalSexes),
  breed: z.string().trim().max(120).optional(),
  birthDate: isoDateSchema.optional(),
  entryDate: isoDateSchema.optional(),
  origin: z.string().trim().max(160).optional(),
  motherEarTag: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotTreatmentDraftSchema = z.object({
  type: z.literal('treatment'),
  animalReference: referenceSchema,
  medicationReference: referenceSchema.optional(),
  treatmentType: z.enum(['vaccination', 'treatment', 'deworming', 'surgery', 'other']),
  description: textSchema,
  dosage: z.string().trim().max(240).optional(),
  administeredBy: z.string().trim().max(160).optional(),
  treatmentDate: isoDateSchema,
  status: z.enum(['scheduled', 'completed', 'cancelled']),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotLotMoveDraftSchema = z.object({
  type: z.literal('lot_move'),
  animalReference: referenceSchema,
  lotReference: referenceSchema,
  joinedAt: isoDateSchema.optional(),
}).strict();

export const gandeoBotFeedMovementDraftSchema = z.object({
  type: z.literal('feed_movement'),
  productReference: referenceSchema,
  movementType: z.enum(['in', 'out', 'adjustment']),
  quantityKg: z.number().positive().max(100_000),
  movementDate: isoDateSchema,
  unitCostEur: z.number().positive().max(100_000).optional(),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotHeatDetectionDraftSchema = z.object({
  type: z.literal('heat_detection'),
  animalReference: referenceSchema,
  detectionDate: isoDateSchema,
  intensity: z.enum(['weak', 'moderate', 'strong']),
  method: z.enum(['visual', 'teaser', 'sensor', 'other']).optional(),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotBreedingDraftSchema = z.object({
  type: z.literal('breeding'),
  femaleReference: referenceSchema,
  eventDate: isoDateSchema,
  method: z.enum(['ai', 'natural', 'embryo_transfer', 'other']),
  status: z.enum(['pending', 'confirmed', 'failed', 'unknown']),
  sire: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('animal'), reference: referenceSchema }),
    z.object({ kind: z.literal('external'), name: referenceSchema }),
    z.object({ kind: z.literal('unknown') }),
  ]).optional(),
  sireBreed: z.string().trim().max(120).optional(),
  semenBatch: z.string().trim().max(160).optional(),
  technician: z.string().trim().max(160).optional(),
  expectedBirthDate: isoDateSchema.optional(),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotPregnancyCheckDraftSchema = z.object({
  type: z.literal('pregnancy_check'),
  animalReference: referenceSchema,
  checkDate: isoDateSchema,
  method: z.enum(['palpation', 'ultrasound', 'blood', 'visual', 'other']).optional(),
  result: z.enum(['positive', 'negative', 'uncertain', 'recheck']),
  expectedBirthDate: isoDateSchema.optional(),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotGestationEventDraftSchema = z.object({
  type: z.literal('gestation_event'),
  animalReference: referenceSchema,
  eventType: z.enum(['abortion', 'loss', 'weaning', 'other']),
  eventDate: isoDateSchema,
  outcome: z.enum(['positive', 'negative', 'uncertain', 'normal', 'complication', 'loss', 'unknown']).optional(),
  details: z.string().trim().max(2_000).optional(),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotFieldActivityDraftSchema = z.object({
  type: z.literal('field_activity'),
  operationalUnitReference: referenceSchema,
  activityType: z.enum(['grazing', 'sector_change', 'mowing', 'inspection', 'note', 'incident']),
  activityDate: isoDateSchema,
  pastureReference: referenceSchema.optional(),
  sectorReference: referenceSchema.optional(),
  lotReference: referenceSchema.optional(),
  incidentCategory: z.enum(['broken_fence', 'no_water', 'animal_out', 'poor_ground', 'other']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  dueDate: isoDateSchema.optional(),
  createTask: z.boolean().optional(),
  areaHectares: z.number().positive().max(100_000).optional(),
  isPartial: z.boolean().optional(),
  cutNumber: z.number().int().positive().max(100).optional(),
  estimatedYieldKg: z.number().positive().max(10_000_000).optional(),
  actualYieldKg: z.number().positive().max(10_000_000).optional(),
  destination: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(2_000).optional(),
}).strict().superRefine((activity, context) => {
  if (activity.activityType === 'incident' && !activity.incidentCategory) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['incidentCategory'], message: 'incident_category_required' });
  }
  if (activity.createTask && activity.activityType !== 'incident') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['createTask'], message: 'activity_task_only_for_incidents' });
  }
});

export const gandeoBotPastureStatusDraftSchema = z.object({
  type: z.literal('pasture_status'),
  pastureReference: referenceSchema,
  pastureStatus: z.enum(['available', 'grazing', 'resting']),
}).strict();

export const gandeoBotGrazingDraftSchema = z.object({
  type: z.literal('grazing_occupation'),
  pastureReference: referenceSchema,
  lotReference: referenceSchema,
  operationalUnitReference: referenceSchema.optional(),
  sectorReference: referenceSchema.optional(),
  startedAt: isoDateSchema,
  notes: textSchema.optional(),
}).strict();

export const gandeoBotLotCreateDraftSchema = z.object({
  type: z.literal('lot_create'),
  name: referenceSchema,
  purpose: z.enum(['fattening', 'breeding', 'sales', 'quarantine', 'pasture', 'other']).default('other'),
  managementFamily: z.enum(['location', 'commercial', 'other']).default('other'),
  description: z.string().trim().max(500).optional(),
}).strict();

export const gandeoBotPastureCreateDraftSchema = z.object({
  type: z.literal('pasture_create'),
  name: referenceSchema,
  areaHectares: z.number().positive().max(100_000).optional(),
  pastureStatus: z.enum(['available', 'grazing', 'resting', 'needs_work']).optional(),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotFeedProductCreateDraftSchema = z.object({
  type: z.literal('feed_product_create'),
  name: referenceSchema,
  category: z.enum(['pasture', 'hay', 'grass_silage', 'corn_silage', 'concentrate', 'mineral', 'supplement', 'water', 'other']).default('other'),
  supplierName: z.string().trim().max(160).optional(),
  dailyConsumptionKg: z.number().min(0).max(100_000).optional(),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

const contactFieldsSchema = z.object({
  type: z.enum(['supplier', 'customer', 'both', 'other']).optional(),
  name: z.string().trim().min(1).max(160).optional(),
  taxId: z.string().trim().max(32).nullable().optional(),
  email: z.string().trim().email().max(254).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  notes: z.string().trim().max(2_000).nullable().optional(),
}).strict().refine((fields) => Object.keys(fields).length > 0, 'empty_contact_update');

export const gandeoBotContactCreateDraftSchema = z.object({
  type: z.literal('contact_create'),
  contactType: z.enum(['supplier', 'customer', 'both', 'other']),
  name: z.string().trim().min(1).max(160),
  taxId: z.string().trim().max(32).optional(),
  email: z.string().trim().email().max(254).optional(),
  phone: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotContactUpdateDraftSchema = z.object({
  type: z.literal('contact_update'),
  contactReference: z.string().trim().min(1).max(160),
  fields: contactFieldsSchema,
}).strict();

export const gandeoBotDocumentUpdateDraftSchema = z.object({
  type: z.literal('document_update'),
  documentReference: z.string().trim().min(1).max(240),
  fields: z.object({
    title: z.string().trim().min(1).max(240).optional(),
    documentType: z.enum(documentTypes).optional(),
    documentDate: isoDateSchema.nullable().optional(),
    supplierName: z.string().trim().max(160).nullable().optional(),
    customerName: z.string().trim().max(160).nullable().optional(),
    invoiceNumber: z.string().trim().max(120).nullable().optional(),
    totalAmount: z.number().positive().max(100_000_000).nullable().optional(),
    currency: z.string().trim().regex(/^[A-Za-z]{3}$/).optional(),
    notes: z.string().trim().max(2_000).nullable().optional(),
  }).strict().refine((fields) => Object.keys(fields).length > 0, 'empty_document_update'),
}).strict();

export const gandeoBotAnimalParentUpdateDraftSchema = z.object({
  type: z.literal('animal_parent_update'),
  animalReference: referenceSchema,
  relationship: z.enum(['mother', 'father']),
  parentReference: referenceSchema.nullable(),
}).strict();

export const gandeoBotFeedPlanCreateDraftSchema = z.object({
  type: z.literal('feed_plan_create'),
  name: referenceSchema,
  stage: z.enum(['calf', 'heifer', 'nurse', 'breeding_female', 'fattening', 'maintenance', 'lactating', 'dry_cow', 'transition', 'dairy_calf', 'custom']),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotFeedPlanLineDraftSchema = z.object({
  type: z.literal('feed_plan_line_add'),
  planReference: referenceSchema,
  productReference: referenceSchema,
  quantityKgPerDay: z.number().min(0).max(100_000).optional(),
  quantityUnit: z.enum(['kg', 'g', 'l', 'unit']).default('kg'),
  frequency: z.enum(['daily', 'weekly', 'as_needed', 'one_off']).default('daily'),
  quantityScope: z.enum(['animal', 'lot', 'intake']).default('animal'),
  schedule: z.string().trim().max(160).optional(),
  optional: z.boolean().default(false),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotFeedPlanAssignDraftSchema = z.object({
  type: z.literal('feed_plan_assign'),
  planReference: referenceSchema,
  target: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('animal'), reference: referenceSchema }),
    z.object({ kind: z.literal('lot'), reference: referenceSchema }),
  ]),
  startDate: isoDateSchema,
  endDate: isoDateSchema.optional(),
  replaceExisting: z.boolean().default(false),
}).strict();

export const gandeoBotAnimalFeedRecordDraftSchema = z.object({
  type: z.literal('animal_feed_record'),
  animalReference: referenceSchema,
  recordDate: isoDateSchema,
  productReference: referenceSchema.optional(),
  quantityKg: z.number().positive().max(100_000).optional(),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

export const gandeoBotTransactionDraftSchema = z.object({
  type: z.literal('transaction_draft'),
  transactionType: z.enum(['expense', 'income']),
  transactionDate: isoDateSchema,
  description: textSchema,
  category: z.enum(['feed', 'veterinary', 'medicine', 'transport', 'animals', 'machinery', 'fuel', 'insurance', 'administration', 'sales', 'other']),
  totalAmount: z.number().positive().max(100_000_000),
  baseAmount: z.number().positive().max(100_000_000).optional(),
  taxAmount: z.number().min(0).max(100_000_000).optional(),
  taxPercentage: z.number().min(0).max(100).optional(),
  notes: z.string().trim().max(2_000).optional(),
}).strict();

const animalProfileFieldsSchema = z.object({
  earTag: z.string().trim().min(1).max(80).optional(),
  name: z.string().trim().max(120).nullable().optional(),
  sex: z.enum(animalSexes).optional(),
  breed: z.string().trim().max(120).nullable().optional(),
  birthDate: isoDateSchema.nullable().optional(),
  entryDate: isoDateSchema.nullable().optional(),
  exitDate: isoDateSchema.nullable().optional(),
  origin: z.string().trim().max(160).nullable().optional(),
  ixpStatus: z.enum(animalIxpStatuses).optional(),
  ixpDate: isoDateSchema.nullable().optional(),
}).strict().refine((fields) => Object.keys(fields).length > 0, 'empty_animal_update');

export const gandeoBotAnimalUpdateDraftSchema = z.object({
  type: z.literal('animal_update'),
  animalReference: referenceSchema,
  fields: animalProfileFieldsSchema,
}).strict();

export const gandeoBotActionDraftSchema = z.discriminatedUnion('type', [
  gandeoBotGrazingDraftSchema,
  gandeoBotBirthDraftSchema,
  gandeoBotWeightDraftSchema,
  gandeoBotAnimalNoteDraftSchema,
  gandeoBotAnimalCreateDraftSchema,
  gandeoBotTreatmentDraftSchema,
  gandeoBotLotMoveDraftSchema,
  gandeoBotFeedMovementDraftSchema,
  gandeoBotHeatDetectionDraftSchema,
  gandeoBotBreedingDraftSchema,
  gandeoBotPregnancyCheckDraftSchema,
  gandeoBotGestationEventDraftSchema,
  gandeoBotFieldActivityDraftSchema,
  gandeoBotPastureStatusDraftSchema,
  gandeoBotTransactionDraftSchema,
  gandeoBotLotCreateDraftSchema,
  gandeoBotPastureCreateDraftSchema,
  gandeoBotFeedProductCreateDraftSchema,
  gandeoBotContactCreateDraftSchema,
  gandeoBotContactUpdateDraftSchema,
  gandeoBotDocumentUpdateDraftSchema,
  gandeoBotAnimalParentUpdateDraftSchema,
  gandeoBotFeedPlanCreateDraftSchema,
  gandeoBotFeedPlanLineDraftSchema,
  gandeoBotFeedPlanAssignDraftSchema,
  gandeoBotAnimalFeedRecordDraftSchema,
  gandeoBotAnimalUpdateDraftSchema,
]);

export type GandeoBotActionDraft = z.infer<typeof gandeoBotActionDraftSchema>;

export type GandeoBotActionDraftDisplay = {
  id?: string;
  draft: GandeoBotActionDraft;
  resolved: {
    motherLabel?: string;
    sireLabel?: string;
    animalLabel?: string;
    medicationLabel?: string;
    lotLabel?: string;
    productLabel?: string;
    unitLabel?: string;
    pastureLabel?: string;
    sectorLabel?: string;
    contactLabel?: string;
    documentLabel?: string;
    parentLabel?: string;
    feedPlanLabel?: string;
  };
};

const openMarker = '[[GANDEO_ACTION_DRAFT]]';
const closeMarker = '[[/GANDEO_ACTION_DRAFT]]';
const maxDraftJsonCharacters = 12_000;
export const maxGandeoActionDrafts = 12;

export function parseGandeoActionDraftBatch(input: unknown) {
  const drafts = z.array(gandeoBotActionDraftSchema).min(1).max(maxGandeoActionDrafts)
    .parse(Array.isArray(input) ? input : [input]);
  const fingerprints = drafts.map((draft) => JSON.stringify(draft));
  if (new Set(fingerprints).size !== fingerprints.length) throw new Error('gandeo_action_duplicate_draft');
  return drafts;
}

export function extractGandeoBotActionDraft(text: string) {
  const start = text.indexOf(openMarker);
  if (start === -1) return { content: text.trim(), rawDraft: null, invalid: false };

  const end = text.indexOf(closeMarker, start + openMarker.length);
  const hasDuplicateMarker = text.indexOf(openMarker, start + openMarker.length) !== -1;
  if (end === -1 || hasDuplicateMarker) {
    return {
      content: text.slice(0, start).trim(),
      rawDraft: null,
      invalid: true,
    };
  }

  const rawDraftText = text.slice(start + openMarker.length, end).trim();
  if (rawDraftText.length > maxDraftJsonCharacters) {
    return { content: text.slice(0, start).trim(), rawDraft: null, invalid: true };
  }

  try {
    const rawDraft: unknown = JSON.parse(rawDraftText);
    const content = `${text.slice(0, start)}${text.slice(end + closeMarker.length)}`.trim();
    return { content, rawDraft, invalid: false };
  } catch {
    return {
      content: text.slice(0, start).trim(),
      rawDraft: null,
      invalid: true,
    };
  }
}

export function normalizeGandeoAnimalReference(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function isValidGandeoRecordDate(value: string, today: string) {
  return isoDateSchema.safeParse(value).success && value <= today;
}
