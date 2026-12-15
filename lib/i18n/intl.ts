import type { Locale } from '@/lib/i18n/config';

export function getIntlLocale(locale: Locale) {
  return locale === 'gl' ? 'gl-ES' : 'es-ES';
}
