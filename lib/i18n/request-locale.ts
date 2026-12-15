export function getLocaleFromPathname(pathname: string) {
  return pathname === '/gl' || pathname.startsWith('/gl/') ? 'gl' : 'es';
}
