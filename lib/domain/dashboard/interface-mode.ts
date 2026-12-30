export const INTERFACE_MODE_COOKIE = 'gandeo-interface-mode';
export const INTERFACE_MODE_STORAGE_KEY = 'gandeo-interface-mode';

export type DashboardInterfaceMode = 'assistant' | 'advanced';

export const DEFAULT_DASHBOARD_INTERFACE_MODE: DashboardInterfaceMode = 'assistant';

export function parseDashboardInterfaceMode(value: unknown): DashboardInterfaceMode | null {
  if (value === 'assistant' || value === 'advanced') {
    return value;
  }
  return null;
}

export function resolveDashboardInterfaceMode({
  queryMode,
  cookieMode,
}: {
  queryMode?: unknown;
  cookieMode?: unknown;
}): DashboardInterfaceMode {
  return (
    parseDashboardInterfaceMode(queryMode)
    ?? parseDashboardInterfaceMode(cookieMode)
    ?? DEFAULT_DASHBOARD_INTERFACE_MODE
  );
}
