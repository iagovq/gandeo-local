import type { WeightSource } from '@/lib/domain/weight/weight.types';

export type WeightImportValidationCode =
  | 'animal_required'
  | 'date_required'
  | 'date_invalid'
  | 'date_future'
  | 'weight_required'
  | 'weight_invalid'
  | 'weight_too_high'
  | 'source_unknown'
  | 'notes_truncated';

export type WeightImportFields = {
  animalEarTag: string | null;
  weightDate: string | null;
  weightKg: number | null;
  source: WeightSource;
  notes: string | null;
  sourceWasUnknown?: boolean;
};

const maxWeightKg = 2_000;
const maxNotesLength = 1_000;

function isRealIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() + 1 === month
    && parsed.getUTCDate() === day;
}

function todayIso(today: Date) {
  return [
    today.getUTCFullYear(),
    String(today.getUTCMonth() + 1).padStart(2, '0'),
    String(today.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

export function validateWeightImportFields(
  input: WeightImportFields,
  today = new Date(),
) {
  const errors: WeightImportValidationCode[] = [];
  const animalEarTag = input.animalEarTag?.trim() || null;
  const weightDate = input.weightDate?.trim() || null;
  const notes = input.notes?.trim() || null;
  const normalizedNotes = notes?.slice(0, maxNotesLength) ?? null;

  if (!animalEarTag) {
    errors.push('animal_required');
  }

  if (!weightDate) {
    errors.push('date_required');
  } else if (!isRealIsoDate(weightDate)) {
    errors.push('date_invalid');
  } else if (weightDate > todayIso(today)) {
    errors.push('date_future');
  }

  if (input.weightKg === null) {
    errors.push('weight_required');
  } else if (!Number.isFinite(input.weightKg) || input.weightKg <= 0) {
    errors.push('weight_invalid');
  } else if (input.weightKg > maxWeightKg) {
    errors.push('weight_too_high');
  }

  if (input.sourceWasUnknown) {
    errors.push('source_unknown');
  }

  if (notes && notes.length > maxNotesLength) {
    errors.push('notes_truncated');
  }

  return {
    valid: errors.every((error) => error === 'source_unknown' || error === 'notes_truncated'),
    notes: normalizedNotes,
    errors,
  };
}

