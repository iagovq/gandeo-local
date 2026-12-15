import type { CreateFarmInput, UpdateFarmInput } from '@/lib/domain/farms/farm.types';

export type NormalizedCreateFarmInput = {
  name: string;
  rega: string;
  farmType: 'beef_cattle' | 'dairy_cattle';
  dairyProcessingEnabled: boolean;
  province: string | null;
  provinceCode: string | null;
  municipality: string | null;
  municipalityCode: string | null;
  islandCode: string | null;
};

function normalizeOptionalText(value: string | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

export function normalizeCreateFarmInput(
  input: CreateFarmInput,
): NormalizedCreateFarmInput {
  return {
    name: input.name.trim(),
    rega: input.rega.trim(),
    farmType: input.farmType ?? 'beef_cattle',
    dairyProcessingEnabled:
      input.farmType === 'dairy_cattle' && input.dairyProcessingEnabled === true,
    province: normalizeOptionalText(input.province),
    provinceCode: normalizeOptionalText(input.provinceCode ?? undefined),
    municipality: normalizeOptionalText(input.municipality),
    municipalityCode: normalizeOptionalText(input.municipalityCode ?? undefined),
    islandCode: normalizeOptionalText(input.islandCode ?? undefined),
  };
}

export function normalizeUpdateFarmInput(input: UpdateFarmInput) {
  return {
    farmId: input.farmId.trim(),
    ...normalizeCreateFarmInput(input),
  };
}
