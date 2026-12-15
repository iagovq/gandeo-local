export type AnimalSexDistributionInput = {
  sex: string | null;
};

export type AnimalBreedDistributionInput = {
  breed: string | null;
};

const labels = {
  es: {
    female: 'Hembras',
    male: 'Machos',
    unknown: 'Sin determinar',
    unspecifiedBreed: 'Sin especificar',
  },
  gl: {
    female: 'Femias',
    male: 'Machos',
    unknown: 'Sen determinar',
    unspecifiedBreed: 'Sen especificar',
  },
} as const;

const breedColors = ['#14b8a6', '#f59e0b', '#8b5cf6', '#f97316', '#38bdf8', '#84cc16'];

export function buildAnimalSexDistribution(
  animals: AnimalSexDistributionInput[],
  locale: 'es' | 'gl',
) {
  const copy = labels[locale];

  return [
    {
      label: copy.female,
      value: animals.filter((animal) => animal.sex === 'female').length,
      color: '#ec4899',
    },
    {
      label: copy.male,
      value: animals.filter((animal) => animal.sex === 'male').length,
      color: '#3b82f6',
    },
    {
      label: copy.unknown,
      value: animals.filter((animal) => !['female', 'male'].includes(animal.sex ?? '')).length,
      color: '#9ca3af',
    },
  ].filter((item) => item.value > 0);
}

export function buildAnimalBreedDistribution(
  animals: AnimalBreedDistributionInput[],
  locale: 'es' | 'gl',
) {
  const copy = labels[locale];
  const unspecifiedKey = '__unspecified__';
  const counts = new Map<string, { key: string; label: string; value: number }>();

  for (const animal of animals) {
    const normalizedBreed = animal.breed?.trim();
    const key = normalizedBreed ? normalizedBreed.toLocaleLowerCase(locale) : unspecifiedKey;
    const current = counts.get(key);

    if (current) {
      current.value += 1;
    } else {
      counts.set(key, {
        key,
        label: normalizedBreed || copy.unspecifiedBreed,
        value: 1,
      });
    }
  }

  const sorted = [...counts.values()].sort((left, right) => (
    right.value - left.value || left.label.localeCompare(right.label, locale)
  ));
  let namedBreedIndex = 0;

  return sorted.map(({ key, label, value }) => ({
    label,
    value,
    color: key === unspecifiedKey
      ? '#9ca3af'
      : breedColors[namedBreedIndex++ % breedColors.length],
  }));
}

export function getAnimalDistributionPercentage(value: number, total: number) {
  if (!Number.isFinite(value) || !Number.isFinite(total) || total <= 0 || value <= 0) {
    return 0;
  }

  return Math.round((value / total) * 100);
}
