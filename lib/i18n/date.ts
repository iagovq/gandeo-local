import type { Locale } from '@/lib/i18n/config';

const shortMonths: Record<Locale, string[]> = {
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'],
  gl: ['xan', 'feb', 'mar', 'abr', 'mai', 'xuñ', 'xul', 'ago', 'set', 'out', 'nov', 'dec'],
};

function parseDate(value: string | Date) {
  if (value instanceof Date) return value;
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value);
}

export function getTodayInputValue(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Madrid',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now).map((part) => [part.type, part.value]),
  ) as Record<string, string>;

  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function formatShortDate(value: string | Date, locale: Locale, options: { year?: boolean } = {}) {
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return String(value);

  const parts = [String(date.getDate()), shortMonths[locale][date.getMonth()]];
  if (options.year) parts.push(String(date.getFullYear()));
  return parts.join(' ');
}

export function formatRegionalDateTime(
  value: string | Date,
  locale: Locale,
  options: Intl.DateTimeFormatOptions,
) {
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    ...options,
    timeZone: 'Europe/Madrid',
  }).format(date);
}
