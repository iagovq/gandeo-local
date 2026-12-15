import type { Animal, AnimalStatus } from '@/lib/domain/animals/animal.types';

export type EconomyPeriod = {
  month: number;
  year: number;
};

export type EconomyPeriodBounds = EconomyPeriod & {
  start: string;
  endExclusive: string;
  closingDate: string;
};

const madridTimeZone = 'Europe/Madrid';
const inactiveStatuses = new Set<AnimalStatus>([
  'sold',
  'dead',
  'missing',
  'archived',
  'exported',
]);

function getMadridDateParts(value: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: madridTimeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);

  return Object.fromEntries(
    parts
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value]),
  ) as { year: string; month: string; day: string };
}

function toDateOnly(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const parts = getMadridDateParts(parsed);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function getCurrentEconomyPeriod(now = new Date()): EconomyPeriod {
  const parts = getMadridDateParts(now);
  return {
    month: Number(parts.month),
    year: Number(parts.year),
  };
}

export function normalizeEconomyPeriod(
  monthValue: string | undefined,
  yearValue: string | undefined,
  now = new Date(),
): EconomyPeriod {
  const month = Number(monthValue);
  const year = Number(yearValue);

  if (
    Number.isInteger(month) &&
    month >= 1 &&
    month <= 12 &&
    Number.isInteger(year) &&
    year >= 1900 &&
    year <= 2100
  ) {
    return { month, year };
  }

  return getCurrentEconomyPeriod(now);
}

export function getEconomyPeriodBounds(period: EconomyPeriod): EconomyPeriodBounds {
  const start = `${period.year}-${String(period.month).padStart(2, '0')}-01`;
  const nextMonth = period.month === 12
    ? { month: 1, year: period.year + 1 }
    : { month: period.month + 1, year: period.year };
  const endExclusive = `${nextMonth.year}-${String(nextMonth.month).padStart(2, '0')}-01`;
  const closingDate = new Date(Date.UTC(nextMonth.year, nextMonth.month - 1, 0))
    .toISOString()
    .slice(0, 10);

  return { ...period, start, endExclusive, closingDate };
}

export function isDateInEconomyPeriod(
  value: string | null | undefined,
  fallback: string,
  period: EconomyPeriod,
) {
  const date = toDateOnly(value) ?? toDateOnly(fallback);
  if (!date) {
    return false;
  }

  const bounds = getEconomyPeriodBounds(period);
  return date >= bounds.start && date < bounds.endExclusive;
}

export function isAnimalActiveAtPeriodEnd(
  animal: Pick<Animal, 'entryDate' | 'exitDate' | 'status' | 'createdAt'>,
  period: EconomyPeriod,
) {
  const bounds = getEconomyPeriodBounds(period);
  const entryDate = toDateOnly(animal.entryDate) ?? toDateOnly(animal.createdAt);
  const exitDate = toDateOnly(animal.exitDate);

  if (!entryDate || entryDate > bounds.closingDate) {
    return false;
  }

  if (exitDate) {
    return exitDate > bounds.closingDate;
  }

  return !inactiveStatuses.has(animal.status);
}
