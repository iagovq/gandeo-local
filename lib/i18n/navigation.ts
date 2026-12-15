import { defaultLocale, getLocale, type Locale } from '@/lib/i18n/config';

export function localizePath(locale: Locale, path = '/') {
  if (path === '/') {
    return `/${locale}`;
  }

  return `/${locale}${path.startsWith('/') ? path : `/${path}`}`;
}

export function getLocaleFromPathname(pathname: string) {
  const [, maybeLocale] = pathname.split('/');
  return getLocale(maybeLocale);
}

export function stripLocaleFromPathname(pathname: string) {
  const [, maybeLocale, ...rest] = pathname.split('/');

  if (!maybeLocale || getLocale(maybeLocale) === defaultLocale && maybeLocale !== defaultLocale) {
    return pathname;
  }

  if (maybeLocale !== 'es' && maybeLocale !== 'gl') {
    return pathname;
  }

  const stripped = `/${rest.join('/')}`;
  return stripped === '/' ? '/' : stripped.replace(/\/$/, '');
}
