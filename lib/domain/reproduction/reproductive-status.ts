function estimatedDate(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + 9, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target.toISOString().slice(0, 10);
}
type Mating = { eventDate: string; status: string; expectedBirthDate: string | null };
type Loss = { eventDate: string; eventType: string; outcome: string | null };
type Check = { checkDate: string; result: string; expectedBirthDate: string | null };

/** Predictions and diagnoses remain separate. New cycles do not rewrite old events. */
export function deriveReproductiveStatus(lastCalving: string | null, matings: Mating[], checks: Check[], events: Loss[] = []) {
  const latestLoss = events.filter((event) => event.eventType === 'abortion' || event.eventType === 'loss' || event.outcome === 'loss').map((event) => event.eventDate).toSorted().at(-1) ?? null;
  const cycleStart = [lastCalving, latestLoss].filter((date): date is string => Boolean(date)).toSorted().at(-1) ?? null;
  const currentMatings = matings.filter((event) => !cycleStart || event.eventDate > cycleStart)
    .toSorted((a, b) => b.eventDate.localeCompare(a.eventDate));
  const latestMating = currentMatings[0] ?? null;
  const latestCheck = checks.filter((check) => !cycleStart || check.checkDate > cycleStart)
    .toSorted((a, b) => b.checkDate.localeCompare(a.checkDate))[0] ?? null;
  const currentCheck = latestCheck && (!latestMating || latestCheck.checkDate >= latestMating.eventDate) ? latestCheck : null;
  const pregnancyConfirmed = currentCheck?.result === 'positive';
  const negative = currentCheck?.result === 'negative';
  const viableMating = latestMating?.status !== 'failed' ? latestMating : null;
  const expectedCalving = negative ? null : pregnancyConfirmed && currentCheck.expectedBirthDate
    ? currentCheck.expectedBirthDate
    : viableMating ? viableMating.expectedBirthDate ?? estimatedDate(viableMating.eventDate) : null;
  return {
    expectedCalving,
    pregnancyConfirmed,
    pregnancyResult: currentCheck?.result ?? null,
    predictionBasis: expectedCalving ? pregnancyConfirmed ? 'positive_check' : 'mating_estimate' : null,
    needsMatingReview: Boolean(lastCalving && currentMatings.length === 0),
  };
}
