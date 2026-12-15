'use server';

import { getAnimalDetailForFarm } from '@/lib/domain/animals/animal.service';
import { getAnimalGenealogy } from '@/lib/domain/animals/genealogy.service';
import { getDocumentsForFarm } from '@/lib/domain/documents/document.service';

export async function getAnimalDetailAction(input: {
  farmId: string;
  animalId: string;
}) {
  return getAnimalDetailForFarm(input.farmId, input.animalId);
}

export async function getAnimalGenealogyAction(input: {
  farmId: string;
  animalId: string;
}) {
  return getAnimalGenealogy(input.farmId, input.animalId);
}

export async function getFarmDocumentsAction(input: { farmId: string }) {
  return getDocumentsForFarm(input.farmId);
}
