import {
  DASHBOARD_MODULE_IDS,
  DEFAULT_DASHBOARD_MODULE_ORDER,
  type DashboardModuleId,
  type DashboardModulePreference,
  type DashboardModulePreferenceInput,
  type DashboardModulePreferenceRow,
} from './dashboard-module.types.ts';

const dashboardModuleIdSet = new Set<string>(DASHBOARD_MODULE_IDS);

export function isDashboardModuleId(value: unknown): value is DashboardModuleId {
  return typeof value === 'string' && dashboardModuleIdSet.has(value);
}

function assertStringArray(value: unknown, field: string): asserts value is string[] {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
    throw new Error(`dashboard_module_preferences_invalid_${field}`);
  }
}

function assertNoDuplicates(values: readonly string[], field: string) {
  if (new Set(values).size !== values.length) {
    throw new Error(`dashboard_module_preferences_duplicate_${field}`);
  }
}

function assertKnownIds(values: readonly string[], field: string) {
  if (values.some((value) => !isDashboardModuleId(value))) {
    throw new Error(`dashboard_module_preferences_unknown_${field}`);
  }
}

function normalizeOrder(values: readonly unknown[] | null | undefined): DashboardModuleId[] {
  const present = new Set<DashboardModuleId>();
  const order: DashboardModuleId[] = [];

  for (const value of values ?? []) {
    if (!isDashboardModuleId(value) || present.has(value)) continue;
    present.add(value);
    order.push(value);
  }

  for (const moduleId of DEFAULT_DASHBOARD_MODULE_ORDER) {
    if (present.has(moduleId)) continue;
    present.add(moduleId);
    order.push(moduleId);
  }

  return order;
}

function normalizeHiddenModules(
  values: readonly unknown[] | null | undefined,
  order: readonly DashboardModuleId[],
): DashboardModuleId[] {
  const requested = new Set(values?.filter(isDashboardModuleId) ?? []);
  return order.filter((moduleId) => requested.has(moduleId));
}

function buildPreference(
  moduleOrder: DashboardModuleId[],
  hiddenModules: DashboardModuleId[],
  isCustomized: boolean,
  schemaVersion = 1,
): DashboardModulePreference {
  const safeHiddenModules = hiddenModules.length === moduleOrder.length ? [] : hiddenModules;

  return {
    moduleOrder,
    hiddenModules: safeHiddenModules,
    schemaVersion,
    isCustomized,
  };
}

export function validateDashboardModulePreferenceInput(
  input: unknown,
): DashboardModulePreference {
  if (!input || typeof input !== 'object') {
    throw new Error('dashboard_module_preferences_invalid_input');
  }

  const candidate = input as Partial<DashboardModulePreferenceInput>;
  assertStringArray(candidate.moduleOrder, 'order');
  assertStringArray(candidate.hiddenModules, 'hidden');

  if (candidate.moduleOrder.length === 0) {
    throw new Error('dashboard_module_preferences_invalid_order');
  }

  assertNoDuplicates(candidate.moduleOrder, 'order');
  assertNoDuplicates(candidate.hiddenModules, 'hidden');
  assertKnownIds(candidate.moduleOrder, 'order');
  assertKnownIds(candidate.hiddenModules, 'hidden');

  const moduleOrder = normalizeOrder(candidate.moduleOrder);
  const hiddenModules = normalizeHiddenModules(candidate.hiddenModules, moduleOrder);

  if (hiddenModules.length === moduleOrder.length) {
    throw new Error('dashboard_module_preferences_empty_navigation');
  }

  return buildPreference(moduleOrder, hiddenModules, true);
}

export function normalizeDashboardModulePreference(
  row: DashboardModulePreferenceRow | null | undefined,
): DashboardModulePreference {
  if (!row) {
    return buildPreference([...DEFAULT_DASHBOARD_MODULE_ORDER], [], false);
  }

  const moduleOrder = normalizeOrder(row.module_order);
  const hiddenModules = normalizeHiddenModules(row.hidden_modules, moduleOrder);
  const schemaVersion = Number.isInteger(row.schema_version) && (row.schema_version ?? 0) > 0
    ? row.schema_version!
    : 1;

  return buildPreference(moduleOrder, hiddenModules, true, schemaVersion);
}

export function getVisibleDashboardModuleIds(
  preferences: DashboardModulePreference,
): DashboardModuleId[] {
  const hiddenModules = new Set(preferences.hiddenModules);
  const visibleModules = preferences.moduleOrder.filter((moduleId) => !hiddenModules.has(moduleId));

  return visibleModules.length > 0
    ? visibleModules
    : [...DEFAULT_DASHBOARD_MODULE_ORDER];
}
