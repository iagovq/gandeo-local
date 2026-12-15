export type AnimalResolution = {
  kind: 'ear_tag_exact' | 'name_exact' | 'suggested' | 'unmatched';
  animalId: string | null;
  suggestionIds: string[];
};

type TreatmentReference = {
  actionId: string;
  animalEarTag: string | null;
  animalName: string | null;
};

type AnimalReference = {
  id: string;
  earTag: string | null;
  name: string | null;
};

type WeightReference = {
  actionId: string;
  animalEarTag: string | null;
};

function normalize(value: unknown) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function editDistance(left: string, right: string) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1]
          + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
    }
    previous.splice(0, previous.length, ...current);
  }

  return previous[right.length];
}

function getSimilarity(left: string, right: string) {
  const longest = Math.max(left.length, right.length);
  return longest === 0 ? 1 : 1 - editDistance(left, right) / longest;
}

function resolveAnimal(
  treatment: TreatmentReference,
  animals: AnimalReference[],
): AnimalResolution {
  const earTag = normalize(treatment.animalEarTag);
  if (earTag) {
    const exact = animals.find((animal) => normalize(animal.earTag) === earTag);
    if (exact) {
      return {
        kind: 'ear_tag_exact',
        animalId: exact.id,
        suggestionIds: [],
      };
    }
  }

  const name = normalize(treatment.animalName);
  if (name) {
    const exactNames = animals.filter((animal) => normalize(animal.name) === name);
    if (exactNames.length === 1) {
      return {
        kind: 'name_exact',
        animalId: exactNames[0].id,
        suggestionIds: [],
      };
    }
  }

  const needle = name || earTag;
  const suggestions = needle
    ? animals
      .map((animal) => {
        const candidates = [normalize(animal.earTag), normalize(animal.name)].filter(Boolean);
        return {
          id: animal.id,
          score: Math.max(...candidates.map((candidate) => getSimilarity(needle, candidate))),
        };
      })
      .filter((candidate) => candidate.score >= 0.65)
      .sort((left, right) => right.score - left.score)
      .slice(0, 3)
      .map((candidate) => candidate.id)
    : [];

  return suggestions.length > 0
    ? { kind: 'suggested', animalId: null, suggestionIds: suggestions }
    : { kind: 'unmatched', animalId: null, suggestionIds: [] };
}

export function resolveTreatmentAnimals<
  T extends TreatmentReference,
>(treatments: T[], animals: AnimalReference[]) {
  return treatments.map((treatment) => ({
    ...treatment,
    animalResolution: resolveAnimal(treatment, animals),
  }));
}

function resolveWeightAnimal(
  weight: WeightReference,
  animals: AnimalReference[],
): AnimalResolution {
  const earTag = normalize(weight.animalEarTag);
  const exact = earTag
    ? animals.filter((animal) => normalize(animal.earTag) === earTag)
    : [];

  if (exact.length === 1) {
    return {
      kind: 'ear_tag_exact',
      animalId: exact[0].id,
      suggestionIds: [],
    };
  }

  const suggestions = earTag
    ? animals
      .map((animal) => ({
        id: animal.id,
        score: getSimilarity(earTag, normalize(animal.earTag)),
      }))
      .filter((candidate) => candidate.score >= 0.65)
      .sort((left, right) => right.score - left.score)
      .slice(0, 3)
      .map((candidate) => candidate.id)
    : [];

  return suggestions.length > 0
    ? { kind: 'suggested', animalId: null, suggestionIds: suggestions }
    : { kind: 'unmatched', animalId: null, suggestionIds: [] };
}

export function resolveWeightAnimals<T extends WeightReference>(
  weights: T[],
  animals: AnimalReference[],
) {
  return weights.map((weight) => ({
    ...weight,
    animalResolution: resolveWeightAnimal(weight, animals),
  }));
}
