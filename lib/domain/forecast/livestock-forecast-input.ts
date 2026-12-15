export function buildLivestockBaseline(
  animals: Array<{ id: string; status: string; birthDate?: string | null; category?: string | null }>,
  pregnancyChecks: Array<{ animalId: string; result: string; checkedOn: string; expectedCalvingOn?: string | null }>,
  _breedingEvents: unknown[],
  births: Array<{ motherAnimalId?: string | null; occurredOn: string }>,
) {
  const warnings: string[] = [];
  const active = animals.filter((animal) => animal.status === 'active');
  const latest = new Map<string, (typeof pregnancyChecks)[number]>();
  for (const check of pregnancyChecks.sort((a, b) => a.checkedOn.localeCompare(b.checkedOn))) latest.set(check.animalId, check);
  const pregnantCows = [...latest.values()].filter((check) => {
    if (check.result !== 'positive') return false;
    if (!check.expectedCalvingOn) warnings.push(`missing_expected_calving:${check.animalId}`);
    return !births.some((birth) => birth.motherAnimalId === check.animalId && birth.occurredOn > check.checkedOn);
  }).length;
  const calves = active.filter((animal) => {
    if (animal.category === 'calf') return true;
    if (!animal.birthDate) return false;
    return Date.now() - new Date(animal.birthDate).getTime() < 365 * 86400000;
  }).length;
  if (active.some((animal) => !animal.category && !animal.birthDate)) warnings.push('animals_missing_age_or_category');
  return { activeAnimals: active.length, pregnantCows, calves, warnings };
}
