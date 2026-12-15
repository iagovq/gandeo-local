import {
  lotManagementFamilies,
  lotPurposes,
  lotStatuses,
  type LotPurpose,
  type CreateLotInput,
  type UpdateLotInput,
} from './lot.types.ts';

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

function normalizePurpose(value: string | null | undefined): LotPurpose {
  return lotPurposes.includes(value as LotPurpose) ? (value as LotPurpose) : 'other';
}

export function getLotManagementFamily(
  purpose: LotPurpose,
  value?: string | null,
) {
  if (lotManagementFamilies.includes(value as (typeof lotManagementFamilies)[number])) {
    return value as (typeof lotManagementFamilies)[number];
  }

  return purpose === 'sales'
    ? 'commercial'
    : purpose === 'other'
      ? 'other'
      : 'location';
}

export function normalizeCreateLotInput(input: CreateLotInput) {
  const purpose = normalizePurpose(input.purpose);

  return {
    farmId: normalizeRequiredText(input.farmId, 'lot_farm_required'),
    name: normalizeRequiredText(input.name, 'lot_name_required'),
    purpose,
    managementFamily: getLotManagementFamily(purpose, input.managementFamily),
    description: normalizeOptionalText(input.description),
  };
}

export function normalizeUpdateLotInput(input: UpdateLotInput) {
  const normalized = normalizeCreateLotInput(input);

  return {
    ...normalized,
    lotId: normalizeRequiredText(input.lotId, 'lot_id_required'),
    status: lotStatuses.includes(input.status as (typeof lotStatuses)[number])
      ? input.status as (typeof lotStatuses)[number]
      : 'active',
  };
}
