import {
  documentTypes,
  type DocumentType,
} from '@/lib/domain/documents/document.types';
import type { AnimalResolution } from '@/lib/domain/document-imports/animal-resolution';
import type { WeightSource } from '@/lib/domain/weight/weight.types';
import type { WeightImportValidationCode } from '@/lib/domain/weight/weight-import.rules';
import type { DairyImportDraft } from '@/lib/domain/document-imports/dairy-import';

export type ExtractedAnimal = {
  earTag: string;
  birthDate: string | null;
  sex: 'female' | 'male' | 'unknown';
  breed: string | null;
  origin: string | null;
};

export type ExtractedMedication = {
  name: string;
  activeIngredient: string | null;
  withdrawalDaysMeat: number | null;
  withdrawalDaysMilk: number | null;
  unit: string | null;
};

export type ExtractedTreatment = {
  actionId?: string;
  sourceFingerprint?: string;
  animalEarTag: string | null;
  animalName?: string | null;
  medicationName: string | null;
  type: 'vaccination' | 'treatment' | 'deworming' | 'surgery' | 'other';
  description: string | null;
  dosage: string | null;
  administeredBy?: string | null;
  treatmentDate: string | null;
  status: 'scheduled' | 'completed';
  source?: {
    section: string;
    row: number;
  };
  animalResolution?: AnimalResolution;
};

export type ExtractedWeight = {
  actionId: string;
  sourceFingerprint: string;
  animalEarTag: string | null;
  animalResolution?: AnimalResolution;
  weightDate: string | null;
  weightKg: number | null;
  source: WeightSource;
  notes: string | null;
  sourceLocation: {
    section: string;
    row: number;
  };
  validationErrors: WeightImportValidationCode[];
};

export type ExtractedLot = {
  name: string;
  createdDate: string | null;
  description: string | null;
  purpose: 'fattening' | 'breeding' | 'sales' | 'quarantine' | 'pasture' | 'other';
};

export type ExtractedLotAssignment = {
  earTag: string;
  lotName: string;
  assignedDate: string | null;
};

export type DocumentExtractionResult = {
  document_type: DocumentType;
  document_date: string | null;
  supplier_name: string | null;
  customer_name: string | null;
  invoice_number: string | null;
  base_amount: number | null;
  tax_amount: number | null;
  tax_percentage: number | null;
  total_amount: number | null;
  currency: string;
  title_suggestion: string | null;
  notes_suggestion: string | null;
  confidence: number | null;
  warnings: string[];
  animals?: ExtractedAnimal[];
  medications?: ExtractedMedication[];
  treatments?: ExtractedTreatment[];
  weights?: ExtractedWeight[];
  lots?: ExtractedLot[];
  lotAssignments?: ExtractedLotAssignment[];
  dairyImport?: DairyImportDraft;
};

const documentTypeSet = new Set<string>(documentTypes);
const invalidDateWarning =
  'La fecha propuesta no tenía un formato claro y se ha dejado vacía.';
const invalidNegativeAmountWarning =
  'El importe propuesto no era válido y se ha dejado vacío.';
const invalidConfidenceWarning =
  'La confianza propuesta no era válida y se ha dejado vacía.';

type ExtractionDebugContext = {
  documentId?: string;
  farmId?: string;
  readResultId?: string;
};

function logExtractionDebug(
  message: string,
  context: ExtractionDebugContext & Record<string, unknown>,
) {
  if (process.env.NODE_ENV !== 'development') {
    return;
  }

  console.info(
    '[gandeo:document-analysis]',
    message,
    JSON.stringify(context),
  );
}

function normalizeOptionalString(value: unknown) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();
  return normalized ? normalized : null;
}

function normalizeDocumentType(value: unknown): DocumentType {
  return typeof value === 'string' && documentTypeSet.has(value)
    ? (value as DocumentType)
    : 'unknown';
}

function normalizeDate(value: unknown) {
  const normalized = normalizeOptionalString(value);

  if (!normalized) {
    return null;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    return normalized;
  }

  const spanishDate = normalized.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);

  if (spanishDate) {
    const [, day, month, year] = spanishDate;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }

  return null;
}

function normalizeAmount(value: unknown) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  let numericText = String(value)
    .trim()
    .replace(/\s/g, '')
    .replace(/[^\d,.-]/g, '');

  if (!/\d/.test(numericText)) return null;

  if (numericText.includes(',') && numericText.includes('.')) {
    numericText = numericText.replace(/\./g, '').replace(',', '.');
  } else if (numericText.includes(',')) {
    numericText = numericText.replace(',', '.');
  }

  const amount = typeof value === 'number' ? value : Number(numericText);

  if (!Number.isFinite(amount) || amount < 0) {
    return null;
  }

  return amount;
}

function normalizePercentage(value: unknown) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const percentage = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
    return null;
  }

  return percentage;
}

function normalizeCurrency(value: unknown) {
  const normalized = normalizeOptionalString(value)?.toUpperCase() ?? 'EUR';
  return /^[A-Z]{3}$/.test(normalized) ? normalized : 'EUR';
}

function normalizeConfidence(value: unknown) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const confidence = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(confidence)) {
    return null;
  }

  return Math.min(1, Math.max(0, confidence));
}

function normalizeWarnings(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((warning) => normalizeOptionalString(warning))
    .filter((warning): warning is string => Boolean(warning));
}

function normalizeAnimalResolution(value: unknown): AnimalResolution | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const resolution = value as Record<string, unknown>;
  const kind = ['ear_tag_exact', 'name_exact', 'suggested', 'unmatched'].includes(
    String(resolution.kind),
  )
    ? String(resolution.kind) as AnimalResolution['kind']
    : 'unmatched';

  return {
    kind,
    animalId: normalizeOptionalString(resolution.animalId),
    suggestionIds: Array.isArray(resolution.suggestionIds)
      ? resolution.suggestionIds
        .map(normalizeOptionalString)
        .filter((id): id is string => Boolean(id))
      : [],
  };
}

const weightValidationCodes = new Set<WeightImportValidationCode>([
  'animal_required',
  'date_required',
  'date_invalid',
  'date_future',
  'weight_required',
  'weight_invalid',
  'weight_too_high',
  'source_unknown',
  'notes_truncated',
]);

export function parseModelJsonResponse(content: string) {
  const trimmed = content.trim();
  const withoutFence = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  const jsonStart = withoutFence.indexOf('{');
  const jsonEnd = withoutFence.lastIndexOf('}');

  if (jsonStart < 0 || jsonEnd < jsonStart) {
    throw new Error('invalid_ai_response');
  }

  try {
    return JSON.parse(withoutFence.slice(jsonStart, jsonEnd + 1)) as Record<
      string,
      unknown
    >;
  } catch {
    throw new Error('invalid_ai_response');
  }
}

export function parseExtractionJson(
  content: string,
  debugContext: ExtractionDebugContext = {},
) {
  let parsed: Record<string, unknown>;

  try {
    parsed = parseModelJsonResponse(content);
  } catch (error) {
    logExtractionDebug('model_parse:failed', {
      ...debugContext,
      error: error instanceof Error ? error.message : 'unknown_error',
      responseLength: content.length,
    });
    throw error;
  }

  try {
    return validateDocumentExtractionResult(parsed, debugContext);
  } catch (error) {
    logExtractionDebug('schema_validation:failed', {
      ...debugContext,
      error: error instanceof Error ? error.message : 'unknown_error',
      keys: Object.keys(parsed),
    });
    throw error;
  }
}

export function validateDocumentExtractionResult(
  value: Record<string, unknown>,
  debugContext: ExtractionDebugContext = {},
): DocumentExtractionResult {
  const warnings = normalizeWarnings(value.warnings);
  const normalizedDate = normalizeDate(value.document_date);
  const normalizedAmount = normalizeAmount(value.total_amount);
  const normalizedConfidence = normalizeConfidence(value.confidence);

  if (normalizeOptionalString(value.document_date) && !normalizedDate) {
    warnings.push(invalidDateWarning);
  }

  if (
    value.total_amount !== null &&
    value.total_amount !== undefined &&
    value.total_amount !== '' &&
    normalizedAmount === null
  ) {
    warnings.push(invalidNegativeAmountWarning);
  }

  if (
    value.confidence !== null &&
    value.confidence !== undefined &&
    value.confidence !== '' &&
    normalizedConfidence === null
  ) {
    warnings.push(invalidConfidenceWarning);
  }

  const result: DocumentExtractionResult = {
    document_type: normalizeDocumentType(value.document_type),
    document_date: normalizedDate,
    supplier_name: normalizeOptionalString(value.supplier_name),
    customer_name: normalizeOptionalString(value.customer_name),
    invoice_number: normalizeOptionalString(value.invoice_number),
    base_amount: normalizeAmount(value.base_amount),
    tax_amount: normalizeAmount(value.tax_amount),
    tax_percentage: normalizePercentage(value.tax_percentage),
    total_amount: normalizedAmount,
    currency: normalizeCurrency(value.currency),
    title_suggestion: normalizeOptionalString(value.title_suggestion),
    notes_suggestion: normalizeOptionalString(value.notes_suggestion),
    confidence: normalizedConfidence,
    warnings: [...new Set(warnings)],
  };

  const dairy = value.dairyImport;
  if (dairy && typeof dairy === 'object') {
    const draft = dairy as Record<string, unknown>;
    if (draft.status === 'draft' && ['production', 'quality', 'delivery', 'settlement', 'contract', 'processing'].includes(String(draft.kind))
      && Array.isArray(draft.rows) && draft.rows.length > 0 && draft.rows.length <= 1000
      && draft.rows.every(row => row && typeof row === 'object' && row.confirmed === false
        && typeof row.actionId === 'string' && typeof row.sourceFingerprint === 'string'
        && row.source && typeof row.source.section === 'string' && Number.isInteger(row.source.row)
        && Array.isArray(row.validationErrors) && row.validationErrors.every((error: unknown) => typeof error === 'string')
        && row.sourceUnits && typeof row.sourceUnits === 'object')) {
      result.dairyImport = { kind: draft.kind, status: 'draft', rows: draft.rows, warnings: normalizeWarnings(draft.warnings) } as DairyImportDraft;
    }
  }

  if (Array.isArray(value.animals)) {
    result.animals = value.animals.map((a: Record<string, unknown>) => ({
      earTag: normalizeOptionalString(a?.earTag) || 'UNKNOWN',
      birthDate: normalizeDate(a?.birthDate),
      sex: (['female', 'male'].includes(a?.sex as string) ? a.sex : 'unknown') as 'female' | 'male' | 'unknown',
      breed: normalizeOptionalString(a?.breed),
      origin: normalizeOptionalString(a?.origin),
    })).filter(a => a.earTag !== 'UNKNOWN');
  }

  if (Array.isArray(value.medications)) {
    result.medications = value.medications.map((m: Record<string, unknown>) => ({
      name: normalizeOptionalString(m?.name) || 'UNKNOWN',
      activeIngredient: normalizeOptionalString(m?.activeIngredient),
      withdrawalDaysMeat: typeof m?.withdrawalDaysMeat === 'number' ? m.withdrawalDaysMeat : null,
      withdrawalDaysMilk: typeof m?.withdrawalDaysMilk === 'number' ? m.withdrawalDaysMilk : null,
      unit: normalizeOptionalString(m?.unit),
    })).filter(m => m.name !== 'UNKNOWN');
  }

  if (Array.isArray(value.treatments)) {
    result.treatments = value.treatments.map((t: Record<string, unknown>) => ({
      actionId: normalizeOptionalString(t?.actionId) ?? undefined,
      sourceFingerprint: normalizeOptionalString(t?.sourceFingerprint) ?? undefined,
      animalEarTag: normalizeOptionalString(t?.animalEarTag),
      animalName: normalizeOptionalString(t?.animalName),
      medicationName: normalizeOptionalString(t?.medicationName),
      type: (['vaccination', 'treatment', 'deworming', 'surgery', 'other'].includes(t?.type as string) ? t.type : 'other') as 'vaccination' | 'treatment' | 'deworming' | 'surgery' | 'other',
      description: normalizeOptionalString(t?.description),
      dosage: normalizeOptionalString(t?.dosage),
      administeredBy: normalizeOptionalString(t?.administeredBy),
      treatmentDate: normalizeDate(t?.treatmentDate),
      status: (['scheduled', 'completed'].includes(t?.status as string) ? t.status : 'completed') as 'scheduled' | 'completed',
      source: t?.source && typeof t.source === 'object'
        ? {
          section: normalizeOptionalString((t.source as Record<string, unknown>).section) ?? 'Documento',
          row: Number((t.source as Record<string, unknown>).row) || 0,
        }
        : undefined,
      animalResolution: normalizeAnimalResolution(t?.animalResolution),
    }));
  }

  if (Array.isArray(value.weights)) {
    result.weights = value.weights
      .map((weight: Record<string, unknown>) => ({
        actionId: normalizeOptionalString(weight?.actionId) ?? '',
        sourceFingerprint: normalizeOptionalString(weight?.sourceFingerprint) ?? '',
        animalEarTag: normalizeOptionalString(weight?.animalEarTag),
        animalResolution: normalizeAnimalResolution(weight?.animalResolution),
        weightDate: normalizeDate(weight?.weightDate),
        weightKg: typeof weight?.weightKg === 'number' && Number.isFinite(weight.weightKg)
          ? weight.weightKg
          : null,
        source: (['manual', 'scale', 'estimate'].includes(String(weight?.source))
          ? weight.source
          : 'manual') as WeightSource,
        notes: normalizeOptionalString(weight?.notes),
        sourceLocation: weight?.sourceLocation && typeof weight.sourceLocation === 'object'
          ? {
            section: normalizeOptionalString(
              (weight.sourceLocation as Record<string, unknown>).section,
            ) ?? 'Documento',
            row: Number((weight.sourceLocation as Record<string, unknown>).row) || 0,
          }
          : { section: 'Documento', row: 0 },
        validationErrors: Array.isArray(weight?.validationErrors)
          ? weight.validationErrors
            .map((code) => String(code) as WeightImportValidationCode)
            .filter((code) => weightValidationCodes.has(code))
          : [],
      }))
      .filter((weight) => weight.actionId && weight.sourceFingerprint);
  }

  if (Array.isArray(value.lots)) {
    result.lots = value.lots
      .map((lot: Record<string, unknown>) => ({
        name: normalizeOptionalString(lot?.name) || 'UNKNOWN',
        createdDate: normalizeDate(lot?.createdDate),
        description: normalizeOptionalString(lot?.description),
        purpose: (
          ['fattening', 'breeding', 'sales', 'quarantine', 'pasture', 'other'].includes(
            lot?.purpose as string,
          )
            ? lot.purpose
            : 'other'
        ) as ExtractedLot['purpose'],
      }))
      .filter((lot) => lot.name !== 'UNKNOWN');
  }

  if (Array.isArray(value.lotAssignments)) {
    result.lotAssignments = value.lotAssignments
      .map((assignment: Record<string, unknown>) => ({
        earTag: normalizeOptionalString(assignment?.earTag) || 'UNKNOWN',
        lotName: normalizeOptionalString(assignment?.lotName) || 'UNKNOWN',
        assignedDate: normalizeDate(assignment?.assignedDate),
      }))
      .filter(
        (assignment) =>
          assignment.earTag !== 'UNKNOWN' && assignment.lotName !== 'UNKNOWN',
      );
  }

  const hasAnyUsefulField = Boolean(
    result.document_type !== 'unknown' ||
      result.document_date ||
      result.supplier_name ||
      result.customer_name ||
      result.invoice_number ||
      result.total_amount ||
      result.title_suggestion ||
      (result.animals && result.animals.length > 0) ||
      (result.medications && result.medications.length > 0) ||
      (result.treatments && result.treatments.length > 0) ||
      (result.weights && result.weights.length > 0) ||
      Boolean(result.dairyImport?.rows.length) ||
      (result.lots && result.lots.length > 0) ||
      (result.lotAssignments && result.lotAssignments.length > 0)
  );

  if (!hasAnyUsefulField) {
    logExtractionDebug('schema_validation:low_quality', {
      ...debugContext,
      documentType: result.document_type,
      hasWarnings: result.warnings.length > 0,
    });
    throw new Error('low_quality_ai_extraction');
  }

  return result;
}
