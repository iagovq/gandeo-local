import { aggregateMilkProduction } from '../dairy-core/dairy-core.rules.ts';
import type { MilkProductionRecordLike } from '../dairy-core/dairy-core.types';
import type {
  DairyMargin,
  DairyProductionAnalytics,
  LactationCurvePoint,
  RateWithDenominator,
} from './dairy-analytics.types.ts';

function utcDate(value: string) {
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) throw new Error('dairy_analytics_date_invalid');
  return parsed;
}

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function round(value: number, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function dateRange(endDate: string, days: number) {
  const end = utcDate(endDate);
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(end);
    date.setUTCDate(end.getUTCDate() - (days - index - 1));
    return isoDate(date);
  });
}

export function summarizeDairyProduction(
  records: readonly MilkProductionRecordLike[],
  endDate: string,
  expectedSlotsPerDay: number,
): DairyProductionAnalytics {
  const days30 = dateRange(endDate, 30);
  const allowed = new Set(days30);
  const confirmed = records.filter((record) => record.status === 'confirmed' && allowed.has(record.recordDate));
  const totals = new Map<string, number>();
  for (const date of days30) {
    const aggregate = aggregateMilkProduction(
      confirmed.filter((record) => record.recordDate === date),
      { expectedSlots: expectedSlotsPerDay },
    );
    if (aggregate.liters !== null) totals.set(date, aggregate.liters);
  }
  const days7 = days30.slice(-7);
  const values7 = days7.flatMap((date) => totals.has(date) ? [totals.get(date)!] : []);
  const values30 = days30.flatMap((date) => totals.has(date) ? [totals.get(date)!] : []);
  const observedPeak = values30.length === 0 ? null : [...totals.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))[0];
  return {
    average7DaysLiters: values7.length ? round(values7.reduce((sum, value) => sum + value, 0) / values7.length) : null,
    average30DaysLiters: values30.length ? round(values30.reduce((sum, value) => sum + value, 0) / values30.length) : null,
    observedPeak: observedPeak ? { date: observedPeak[0], liters: observedPeak[1] } : null,
    coverage7DaysPercent: round(values7.length / 7 * 100, 0),
    coverage30DaysPercent: round(values30.length / 30 * 100, 0),
    missingDates: days30.filter((date) => !totals.has(date)),
    status: values30.length ? 'available' : 'insufficient_data',
  };
}

export function buildLactationCurve(
  lactationStart: string,
  observations: readonly { date: string; liters: number }[],
  bucketDays = 30,
): LactationCurvePoint[] {
  if (!Number.isInteger(bucketDays) || bucketDays <= 0) throw new Error('dairy_curve_bucket_invalid');
  const start = utcDate(lactationStart).getTime();
  const buckets = new Map<number, number[]>();
  for (const observation of observations) {
    if (!Number.isFinite(observation.liters) || observation.liters < 0) continue;
    const daysInMilk = Math.floor((utcDate(observation.date).getTime() - start) / 86_400_000);
    if (daysInMilk < 0) continue;
    const period = Math.floor(daysInMilk / bucketDays) + 1;
    buckets.set(period, [...(buckets.get(period) ?? []), observation.liters]);
  }
  return [...buckets.entries()].sort(([left], [right]) => left - right).map(([period, values]) => ({
    period,
    daysInMilkStart: (period - 1) * bucketDays,
    averageLiters: round(values.reduce((sum, value) => sum + value, 0) / values.length),
    observations: values.length,
    source: 'measured' as const,
  }));
}

export function calculateRateWithDenominator(numerator: number, denominator: number): RateWithDenominator {
  if (!Number.isInteger(numerator) || !Number.isInteger(denominator) || numerator < 0 || denominator < 0 || numerator > denominator) throw new Error('dairy_rate_invalid');
  return denominator === 0
    ? { numerator, denominator, percent: null, status: 'insufficient_data' }
    : { numerator, denominator, percent: round(numerator / denominator * 100), status: 'available' };
}

export function calculateDairyMargin(input: { revenueCents: number; feedCostCents: number; otherCostCents: number; liters: number }): DairyMargin {
  const values = [input.revenueCents, input.feedCostCents, input.otherCostCents, input.liters];
  if (values.some((value) => !Number.isFinite(value) || value < 0)) throw new Error('dairy_margin_input_invalid');
  const costCents = Math.round(input.feedCostCents + input.otherCostCents);
  const marginCents = Math.round(input.revenueCents - costCents);
  return {
    revenueCents: Math.round(input.revenueCents),
    costCents,
    marginCents,
    marginCentsPerLiter: input.liters > 0 ? round(marginCents / input.liters) : null,
    status: input.liters > 0 ? 'available' : 'insufficient_data',
  };
}
