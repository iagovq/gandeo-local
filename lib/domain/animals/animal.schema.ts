import {
  animalSexes,
  animalStatuses,
  animalIxpStatuses,
  type AnimalSex,
  type AnimalStatus,
  type AnimalIxpStatus,
  type CreateAnimalInput,
  type UpdateAnimalInput,
} from '@/lib/domain/animals/animal.types';

function normalizeOptionalText(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function normalizeRequiredText(value: string | null | undefined, errorCode: string) {
  const normalized = normalizeOptionalText(value);

  if (!normalized) {
    throw new Error(errorCode);
  }

  return normalized;
}

function normalizeDate(value: string | null | undefined, errorCode = 'animal_date_invalid') {
  const normalized = normalizeOptionalText(value);

  if (!normalized) {
    return null;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw new Error(errorCode);
  }

  return normalized;
}

function normalizeSex(value: string | null | undefined): AnimalSex {
  return animalSexes.includes(value as AnimalSex) ? (value as AnimalSex) : 'unknown';
}

function normalizeStatus(value: string | null | undefined): AnimalStatus {
  return animalStatuses.includes(value as AnimalStatus)
    ? (value as AnimalStatus)
    : 'active';
}

function normalizeIxpStatus(value: string | null | undefined): AnimalIxpStatus {
  return animalIxpStatuses.includes(value as AnimalIxpStatus)
    ? (value as AnimalIxpStatus)
    : 'none';
}

function assertDateOrder(entryDate: string | null, exitDate: string | null) {
  if (entryDate && exitDate && exitDate < entryDate) {
    throw new Error('animal_exit_before_entry');
  }
}

function assertNotFutureDate(value: string | null, errorCode: string) {
  const today = new Date().toISOString().slice(0, 10);

  if (value && value > today) {
    throw new Error(errorCode);
  }
}

export function normalizeCreateAnimalInput(input: CreateAnimalInput) {
  const farmId = normalizeRequiredText(input.farmId, 'animal_farm_required');
  const earTag = normalizeRequiredText(input.earTag, 'animal_ear_tag_required');
  const birthDate = normalizeDate(input.birthDate, 'animal_birth_date_invalid');
  const entryDate = normalizeDate(input.entryDate, 'animal_entry_date_invalid');
  const status = normalizeStatus(input.status);

  assertNotFutureDate(birthDate, 'animal_birth_date_invalid');
  assertNotFutureDate(entryDate, 'animal_entry_date_invalid');

  return {
    farmId,
    lotId: normalizeOptionalText(input.lotId),
    earTag,
    name: normalizeOptionalText(input.name),
    sex: normalizeSex(input.sex),
    breed: normalizeOptionalText(input.breed),
    birthDate,
    entryDate,
    exitDate: null,
    status,
    origin: normalizeOptionalText(input.origin),
    motherEarTag: normalizeOptionalText(input.motherEarTag),
    notes: normalizeOptionalText(input.notes),
    ixpStatus: normalizeIxpStatus(input.ixpStatus),
    ixpDate: normalizeDate(input.ixpDate, 'animal_date_invalid'),
  };
}

export function normalizeUpdateAnimalInput(input: UpdateAnimalInput) {
  const animalId = normalizeRequiredText(input.animalId, 'animal_id_required');
  const earTag = normalizeRequiredText(input.earTag, 'animal_ear_tag_required');
  const birthDate = normalizeDate(input.birthDate, 'animal_birth_date_invalid');
  const entryDate = normalizeDate(input.entryDate, 'animal_entry_date_invalid');
  const exitDate = normalizeDate(input.exitDate, 'animal_exit_date_invalid');

  assertDateOrder(entryDate, exitDate);
  assertNotFutureDate(birthDate, 'animal_birth_date_invalid');
  assertNotFutureDate(entryDate, 'animal_entry_date_invalid');

  return {
    animalId,
    lotId: normalizeOptionalText(input.lotId),
    earTag,
    name: normalizeOptionalText(input.name),
    sex: normalizeSex(input.sex),
    breed: normalizeOptionalText(input.breed),
    birthDate,
    entryDate,
    exitDate,
    status: normalizeStatus(input.status),
    origin: normalizeOptionalText(input.origin),
    motherEarTag: normalizeOptionalText(input.motherEarTag),
    notes: normalizeOptionalText(input.notes),
    ixpStatus: normalizeIxpStatus(input.ixpStatus),
    ixpDate: normalizeDate(input.ixpDate, 'animal_date_invalid'),
  };
}
