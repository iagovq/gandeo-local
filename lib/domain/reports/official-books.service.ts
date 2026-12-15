import { getAnimalsForFarm } from '@/lib/domain/animals/animal.service';
import { getTreatmentsForFarm } from '@/lib/domain/health/health.service';
import { createClient } from '@/lib/supabase/server';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type { TreatmentWithMedication } from '@/lib/domain/health/health.types';

export type LivestockRegisterData = {
  farmId: string;
  generatedAt: string;
  animals: Animal[];
};

export type VeterinaryTreatmentsData = {
  farmId: string;
  generatedAt: string;
  treatments: (TreatmentWithMedication & { animalEarTag?: string })[];
};

export async function getLivestockRegisterData(farmId: string): Promise<LivestockRegisterData> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthorized');

  const animals = await getAnimalsForFarm(farmId);

  return {
    farmId,
    generatedAt: new Date().toISOString(),
    animals,
  };
}

export async function getVeterinaryTreatmentsData(farmId: string): Promise<VeterinaryTreatmentsData> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthorized');

  const [treatments, animals] = await Promise.all([
    getTreatmentsForFarm(farmId),
    getAnimalsForFarm(farmId),
  ]);

  const animalMap = new Map(animals.map((a) => [a.id, a.earTag]));

  const treatmentsWithTags = treatments.map((t) => ({
    ...t,
    animalEarTag: animalMap.get(t.animalId) ?? 'Desconocido',
  }));

  // Sort by treatment date descending
  treatmentsWithTags.sort((a, b) => b.treatmentDate.localeCompare(a.treatmentDate));

  return {
    farmId,
    generatedAt: new Date().toISOString(),
    treatments: treatmentsWithTags,
  };
}
