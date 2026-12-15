export function countActiveAnimalsByLot<T extends { lotId: string; animalId: string }>(
  memberships: T[],
  activeAnimalIds: ReadonlySet<string>,
) {
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  for (const membership of memberships) {
    if (!activeAnimalIds.has(membership.animalId)) continue;
    const key = `${membership.lotId}:${membership.animalId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    counts.set(membership.lotId, (counts.get(membership.lotId) ?? 0) + 1);
  }
  return counts;
}
