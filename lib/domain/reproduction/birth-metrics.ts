import type { BirthWithDetails } from '@/lib/domain/reproduction/reproduction.types';

const dayMs = 24 * 60 * 60 * 1000;

function dateToUtcDay(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function ageInMonths(birthDate: string | null | undefined, onDate: string) {
  if (!birthDate) return null;
  const born = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  const on = /^(\d{4})-(\d{2})-(\d{2})$/.exec(onDate);
  if (!born || !on) return null;
  let months = (Number(on[1]) - Number(born[1])) * 12 + Number(on[2]) - Number(born[2]);
  if (Number(on[3]) < Number(born[3])) months -= 1;
  return months >= 0 ? months : null;
}

function sireKey(birth: BirthWithDetails) {
  if (birth.sireId) return `animal:${birth.sireId}`;
  const tag = birth.sireEarTag?.trim().toLocaleLowerCase();
  const name = birth.sireName?.trim().toLocaleLowerCase();
  const external = tag || name;
  return external ? `external:${external}` : null;
}

/** Adds reproductive indicators from the recorded history without storing duplicate facts. */
export function addBirthMetrics(births: BirthWithDetails[]): BirthWithDetails[] {
  const byMother = new Map<string, BirthWithDetails[]>();
  const sireBirthCounts = new Map<string, number>();

  for (const birth of births) {
    const records = byMother.get(birth.motherId) ?? [];
    records.push(birth);
    byMother.set(birth.motherId, records);
    const key = sireKey(birth);
    if (key) sireBirthCounts.set(key, (sireBirthCounts.get(key) ?? 0) + 1);
  }

  const metrics = new Map<string, BirthWithDetails['metrics']>();
  for (const records of byMother.values()) {
    records.sort((left, right) => left.birthDate.localeCompare(right.birthDate) || left.createdAt.localeCompare(right.createdAt));
    records.forEach((birth, index) => {
      const previousDay = index > 0 ? dateToUtcDay(records[index - 1].birthDate) : null;
      const currentDay = dateToUtcDay(birth.birthDate);
      const interval = previousDay !== null && currentDay !== null
        ? Math.round((currentDay - previousDay) / dayMs)
        : null;
      metrics.set(birth.id, {
        motherParity: index + 1,
        intercalvingDays: interval !== null && interval >= 0 ? interval : null,
        motherAgeMonths: ageInMonths(birth.mother?.birthDate, birth.birthDate),
        sireBirthCount: sireBirthCounts.get(sireKey(birth) ?? '') ?? null,
      });
    });
  }

  return births.map((birth) => ({ ...birth, metrics: metrics.get(birth.id) ?? {
    motherParity: null,
    intercalvingDays: null,
    motherAgeMonths: null,
    sireBirthCount: null,
  } }));
}
