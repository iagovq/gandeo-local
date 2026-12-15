type Membership = { animalId: string; lotId: string; joinedAt: string; leftAt: string | null };
type Occupation = { lotId: string | null; startedAt: string; endedAt: string | null; occupationKind: string; status: string };
const dayMs = 86_400_000;

/** Actual recorded overlaps, including changes in lot composition. No livestock-unit conversion. */
export function calculateGrazingPressure(occupation: Occupation, memberships: Membership[], asOf: string) {
  if (occupation.occupationKind !== 'grazing' || !['active', 'completed'].includes(occupation.status) || !occupation.lotId) {
    return { animalCount: null, animalDays: null, durationDays: null };
  }
  const start = Date.parse(occupation.startedAt);
  const end = Math.min(Date.parse(occupation.endedAt ?? asOf), Date.parse(asOf));
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return { animalCount: null, animalDays: null, durationDays: null };
  }
  const byAnimal = new Map<string, Array<[number, number]>>();
  for (const membership of memberships) {
    if (membership.lotId !== occupation.lotId) continue;
    const joined = Math.max(start, Date.parse(membership.joinedAt));
    const left = Math.min(end, Date.parse(membership.leftAt ?? asOf));
    if (!Number.isFinite(joined) || !Number.isFinite(left) || left <= joined) continue;
    const intervals = byAnimal.get(membership.animalId) ?? [];
    intervals.push([joined, left]);
    byAnimal.set(membership.animalId, intervals);
  }
  let milliseconds = 0;
  for (const intervals of byAnimal.values()) {
    intervals.sort((a, b) => a[0] - b[0]);
    let [from, to] = intervals[0];
    for (const [nextFrom, nextTo] of intervals.slice(1)) {
      if (nextFrom <= to) to = Math.max(to, nextTo);
      else { milliseconds += to - from; from = nextFrom; to = nextTo; }
    }
    milliseconds += to - from;
  }
  return {
    animalCount: byAnimal.size || null,
    animalDays: byAnimal.size ? milliseconds / dayMs : null,
    durationDays: (end - start) / dayMs,
  };
}
