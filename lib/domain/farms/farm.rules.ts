import { normalizeCreateFarmInput, normalizeUpdateFarmInput } from './farm.schema.ts';
import type {
  CreateFarmInput,
  FarmInvitationRole,
  InviteFarmMemberInput,
  UpdateFarmInput,
} from '@/lib/domain/farms/farm.types';

export function validateCreateFarmInput(input: CreateFarmInput) {
  const normalized = normalizeCreateFarmInput(input);

  if (!['beef_cattle', 'dairy_cattle'].includes(normalized.farmType)) {
    throw new Error('farm_type_invalid');
  }

  if (!normalized.name) {
    throw new Error('El nombre de la explotacion es obligatorio.');
  }

  if (normalized.name.length > 120) {
    throw new Error('El nombre de la explotacion no puede superar 120 caracteres.');
  }

  if (!normalized.rega) {
    throw new Error('El código REGA / CEA es obligatorio.');
  }

  if (normalized.rega.length > 40) {
    throw new Error('El código REGA / CEA no puede superar 40 caracteres.');
  }

  return normalized;
}

export function validateUpdateFarmInput(input: UpdateFarmInput) {
  const normalized = normalizeUpdateFarmInput(input);

  if (!normalized.farmId) {
    throw new Error('farm_update_not_found');
  }

  try {
    validateCreateFarmInput({
      name: normalized.name,
      rega: normalized.rega,
      farmType: normalized.farmType,
      dairyProcessingEnabled: normalized.dairyProcessingEnabled,
      province: normalized.province ?? undefined,
      provinceCode: normalized.provinceCode,
      municipality: normalized.municipality ?? undefined,
      municipalityCode: normalized.municipalityCode,
      islandCode: normalized.islandCode,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';

    if (message.includes('nombre')) throw new Error('farm_update_name_invalid');
    if (message.includes('REGA')) throw new Error('farm_update_rega_invalid');
    throw error;
  }

  return normalized;
}

export function normalizeInviteEmail(email: string) {
  return email.trim().toLowerCase();
}

export function validateInviteFarmMemberInput(input: InviteFarmMemberInput) {
  const email = normalizeInviteEmail(input.email);
  const role = input.role || 'member';

  if (!input.farmId) {
    throw new Error('farm_invite_farm_required');
  }

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new Error('farm_invite_email_invalid');
  }

  if (!['admin', 'member', 'viewer'].includes(role)) {
    throw new Error('farm_invite_role_invalid');
  }

  return {
    farmId: input.farmId,
    email,
    role: role as FarmInvitationRole,
  };
}
