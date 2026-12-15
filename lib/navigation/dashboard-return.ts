import type { Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';

export const DASHBOARD_RETURN_STORAGE_KEY = 'gandeo-dashboard-return-context';

export type DashboardReturnContext = {
  pathname: string;
  search: string;
  scrollY: number;
};

export function resolveDashboardReturnHref(
  candidate: string | undefined,
  locale: Locale,
  fallback: string,
) {
  if (!candidate || candidate.startsWith('//')) return fallback;

  try {
    const url = new URL(candidate, 'https://app.gandeo.com');
    const dashboardPrefix = localizePath(locale, '/dashboard');
    const isDashboardPath = url.pathname === dashboardPrefix || url.pathname.startsWith(`${dashboardPrefix}/`);

    if (url.origin !== 'https://app.gandeo.com' || !isDashboardPath) {
      return fallback;
    }

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
