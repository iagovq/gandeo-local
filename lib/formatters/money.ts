import type { Locale } from '@/lib/i18n/config';

type MoneyLocale = Locale | 'es-ES' | 'gl-ES';

function toFiniteAmount(value: number | string | null | undefined) {
  const amount = Number(value ?? 0);

  return Number.isFinite(amount) ? amount : 0;
}

export function formatMoney(
  value: number | string | null | undefined,
  {
    currency = 'EUR',
    locale = 'es',
  }: {
    currency?: string;
    locale?: MoneyLocale;
  } = {},
) {
  // Both supported languages use the same numeric convention. Format it
  // deterministically so SSR and hydration agree in browsers without gl-ES
  // ICU data (and in headless browsers with limited es-ES data).
  void locale;
  const amount = toFiniteAmount(value);
  const cents = Math.round((Math.abs(amount) + Number.EPSILON) * 100);
  const euros = Math.floor(cents / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const decimals = String(cents % 100).padStart(2, '0');
  const sign = amount < 0 && cents > 0 ? '-' : '';
  return `${sign}${euros},${decimals}\u00a0${currency === 'EUR' ? '€' : currency}`;
}
