const APP_ROUTE_PREFIXES = [
  '/dashboard',
  '/es/dashboard',
  '/gl/dashboard',
  '/login',
  '/es/login',
  '/gl/login',
  '/demo',
  '/es/demo',
  '/gl/demo',
];

export function isAppHost(host: string | null | undefined) {
  if (!host) return false;
  const normalizedHost = host.toLowerCase().split(':')[0] ?? '';
  return normalizedHost === 'app.gandeo.com' || normalizedHost.startsWith('app.') || normalizedHost.includes('app-');
}

export function isAppRoute(pathname: string | null | undefined) {
  if (!pathname) return false;
  return APP_ROUTE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function shouldExposeAppManifest(input: {
  host?: string | null;
  pathname?: string | null;
}) {
  return isAppHost(input.host) || isAppRoute(input.pathname);
}
