type Observation = { id: string; animalId: string; weightDate: string; weightKg: number; source: string };

function elapsedDays(from: string, to: string) {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
}

/** Same-day observations are retained, but never used as a zero-day growth interval. */
export function addGrowthMetrics<T extends Observation>(records: T[]) {
  const byAnimal = new Map<string, T[]>();
  for (const record of records) {
    if (!Number.isFinite(record.weightKg) || record.weightKg <= 0) continue;
    const observations = byAnimal.get(record.animalId) ?? [];
    observations.push(record);
    byAnimal.set(record.animalId, observations);
  }
  const metrics = new Map<string, {
    previousWeight: number | null; previousWeightDate: string | null;
    intervalDays: number | null; gainKg: number | null; dailyGain: number | null;
    dailyGainFromFirst: number | null; estimatedInterval: boolean;
  }>();
  for (const observations of byAnimal.values()) {
    observations.sort((a, b) => a.weightDate.localeCompare(b.weightDate) || a.id.localeCompare(b.id));
    for (const [index, observation] of observations.entries()) {
      const previous = observations.slice(0, index).findLast((item) => item.weightDate < observation.weightDate);
      const first = observations[0];
      const days = previous ? elapsedDays(previous.weightDate, observation.weightDate) : null;
      const firstDays = elapsedDays(first.weightDate, observation.weightDate);
      const gain = previous ? observation.weightKg - previous.weightKg : null;
      metrics.set(observation.id, {
        previousWeight: previous?.weightKg ?? null,
        previousWeightDate: previous?.weightDate ?? null,
        intervalDays: days !== null && days > 0 ? days : null,
        gainKg: gain,
        dailyGain: days !== null && days > 0 && gain !== null ? gain / days : null,
        dailyGainFromFirst: firstDays > 0 ? (observation.weightKg - first.weightKg) / firstDays : null,
        estimatedInterval: observation.source === 'estimate' || previous?.source === 'estimate',
      });
    }
  }
  return records.map((record) => ({ ...record, ...metrics.get(record.id) }));
}
