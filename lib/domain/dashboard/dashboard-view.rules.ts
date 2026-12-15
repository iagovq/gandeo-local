import {
  DASHBOARD_VIEW_IDS,
  DASHBOARD_VIEW_HEADING_IDS,
  DASHBOARD_VIEW_MODULE_IDS,
  type DashboardViewFeatureFlags,
  type DashboardViewHeadingCatalogEntry,
  type DashboardViewHeadingId,
  type DashboardViewId,
  type DashboardViewLayoutCatalog,
  type DashboardViewLayoutItem,
  type DashboardViewModuleId,
  type DashboardViewModuleLayoutItem,
  type DashboardViewPreference,
  type DashboardViewPreferenceInput,
  type DashboardViewPreferenceRow,
  type DashboardViewProductCapabilities,
} from './dashboard-view.types.ts';

const dashboardViewIdSet = new Set<string>(DASHBOARD_VIEW_IDS);

const moduleFeatureRequirements: Partial<Record<DashboardViewModuleId, keyof DashboardViewFeatureFlags>> = {
  'kpi-profitability': 'animal_profit',
  profitability: 'animal_profit',
  'market-valuation': 'animal_profit',
  'financial-health': 'professional_finance',
  pastures: 'pastures',
  reports: 'operational_reports',
};

const moduleCapabilityRequirements: Partial<
  Record<DashboardViewModuleId, keyof DashboardViewProductCapabilities>
> = {
  'market-valuation': 'beefMarketValuation',
  'dairy-production': 'milkProduction',
  'dairy-quality': 'milkQuality',
  'dairy-withdrawals': 'milkWithdrawals',
  'dairy-operations': 'milkProduction',
  'udder-health': 'udderHealth',
  'dairy-analytics': 'dairyAnalytics',
  'milk-commercial': 'milkCommercial',
  'dairy-margin': 'dairyAnalytics',
  'dairy-forecast': 'dairyForecast',
  'dairy-processing': 'dairyProcessing',
};

const legacyProductCapabilities: DashboardViewProductCapabilities = {
  beefMarketValuation: true,
  milkProduction: false,
  milkQuality: false,
  milkCommercial: false,
  milkWithdrawals: false,
  udderHealth: false,
  dairyAnalytics: false,
  dairyForecast: false,
  dairyProcessing: false,
};

export const MAX_DASHBOARD_HEADING_LENGTH = 80;

const headingCatalogByView: Record<DashboardViewId, readonly DashboardViewHeadingCatalogEntry[]> = {
  overview: [],
  animals: [{ id: 'animals-operations', beforeModuleId: 'health' }],
  economy: [],
  tools: [
    { id: 'tools-documents', beforeModuleId: 'documents' },
    { id: 'tools-subsidies', beforeModuleId: 'subsidies' },
    { id: 'tools-tools', beforeModuleId: 'pastures' },
    { id: 'tools-cuaderno', beforeModuleId: 'cuaderno' },
    { id: 'tools-reports', beforeModuleId: 'reports' },
  ],
};

export function isDashboardViewId(value: unknown): value is DashboardViewId {
  return typeof value === 'string' && dashboardViewIdSet.has(value);
}

export function getDashboardViewModuleIds(
  viewId: DashboardViewId,
  features: DashboardViewFeatureFlags,
  productCapabilities: DashboardViewProductCapabilities = legacyProductCapabilities,
): DashboardViewModuleId[] {
  return DASHBOARD_VIEW_MODULE_IDS[viewId].filter((moduleId) => {
    const feature = moduleFeatureRequirements[moduleId];
    const capability = moduleCapabilityRequirements[moduleId];
    return (!feature || features[feature])
      && (!capability || productCapabilities[capability]);
  }) as DashboardViewModuleId[];
}

export function getDefaultDashboardViewOrder(
  viewId: DashboardViewId,
  features: DashboardViewFeatureFlags,
  productCapabilities?: DashboardViewProductCapabilities,
): DashboardViewModuleId[] {
  return [...getDashboardViewModuleIds(viewId, features, productCapabilities)];
}

function createBuiltInHeadingItem(id: DashboardViewHeadingId): DashboardViewLayoutItem {
  return { kind: 'heading', id, builtIn: true, hidden: false };
}

function buildMixedItems(
  viewId: DashboardViewId,
  availableModuleIds: readonly DashboardViewModuleId[],
  moduleOrder = availableModuleIds,
  hiddenModules: readonly DashboardViewModuleId[] = [],
): DashboardViewLayoutItem[] {
  const available = new Set(availableModuleIds);
  const hidden = new Set(hiddenModules);
  const headings = headingCatalogByView[viewId];
  const items: DashboardViewLayoutItem[] = [];

  for (const moduleId of moduleOrder) {
    if (!available.has(moduleId)) continue;

    for (const heading of headings) {
      if (heading.beforeModuleId === moduleId && available.has(heading.beforeModuleId)) {
        items.push(createBuiltInHeadingItem(heading.id));
      }
    }

    items.push({ kind: 'module', id: moduleId, hidden: hidden.has(moduleId) });
  }

  return items;
}

export function getDashboardViewLayoutCatalog(
  viewId: DashboardViewId,
  availableModuleIds: readonly DashboardViewModuleId[],
): DashboardViewLayoutCatalog {
  const headings = headingCatalogByView[viewId].filter((heading) =>
    availableModuleIds.includes(heading.beforeModuleId),
  );

  return {
    headings,
    headingIds: headings.map((heading) => heading.id),
    defaultItems: buildMixedItems(viewId, availableModuleIds),
  };
}

function assertStringArray(value: unknown, field: string): asserts value is string[] {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
    throw new Error(`dashboard_view_preferences_invalid_${field}`);
  }
}

function assertNoDuplicates(values: readonly string[], field: string) {
  if (new Set(values).size !== values.length) {
    throw new Error(`dashboard_view_preferences_duplicate_${field}`);
  }
}

function assertKnownView(viewId: unknown): asserts viewId is DashboardViewId {
  if (!isDashboardViewId(viewId)) {
    throw new Error('dashboard_view_preferences_unknown_view');
  }
}

function assertKnownModules(
  values: readonly string[],
  availableModuleIds: readonly DashboardViewModuleId[],
  field: string,
) {
  const available = new Set(availableModuleIds);
  if (values.some((value) => !available.has(value as DashboardViewModuleId))) {
    throw new Error(`dashboard_view_preferences_unknown_${field}`);
  }
}

function normalizeOrder(
  values: readonly unknown[] | null | undefined,
  availableModuleIds: readonly DashboardViewModuleId[],
): DashboardViewModuleId[] {
  const available = new Set(availableModuleIds);
  const present = new Set<DashboardViewModuleId>();
  const order: DashboardViewModuleId[] = [];

  for (const value of Array.isArray(values) ? values : []) {
    if (typeof value !== 'string' || !available.has(value as DashboardViewModuleId)) continue;
    const moduleId = value as DashboardViewModuleId;
    if (present.has(moduleId)) continue;
    present.add(moduleId);
    order.push(moduleId);
  }

  for (const moduleId of availableModuleIds) {
    if (present.has(moduleId)) continue;
    present.add(moduleId);
    order.push(moduleId);
  }

  return order;
}

function normalizeHiddenModules(
  values: readonly unknown[] | null | undefined,
  order: readonly DashboardViewModuleId[],
): DashboardViewModuleId[] {
  const requested = new Set(values?.filter((value): value is string => typeof value === 'string') ?? []);
  return order.filter((moduleId) => requested.has(moduleId));
}

function isBuiltInHeadingId(value: string): value is DashboardViewHeadingId {
  return DASHBOARD_VIEW_HEADING_IDS.includes(value as DashboardViewHeadingId);
}

function isCustomHeadingId(value: string): value is `custom-heading:${string}` {
  return /^custom-heading:[a-zA-Z0-9_-]{1,80}$/.test(value);
}

function normalizeHeadingText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text && text.length <= MAX_DASHBOARD_HEADING_LENGTH ? text : undefined;
}

function normalizeLayoutItems(
  values: readonly unknown[] | null | undefined,
  viewId: DashboardViewId,
  availableModuleIds: readonly DashboardViewModuleId[],
  fallbackOrder: readonly DashboardViewModuleId[],
  fallbackHiddenModules: readonly DashboardViewModuleId[],
): DashboardViewLayoutItem[] {
  const availableModules = new Set(availableModuleIds);
  const catalog = getDashboardViewLayoutCatalog(viewId, availableModuleIds);
  const knownHeadings = new Set(catalog.headingIds);
  const present = new Set<string>();
  const items: DashboardViewLayoutItem[] = [];

  for (const value of Array.isArray(values) ? values : []) {
    if (!value || typeof value !== 'object') continue;
    const candidate = value as Record<string, unknown>;
    const id = typeof candidate.id === 'string' ? candidate.id : '';
    if (!id || present.has(id)) continue;

    if (candidate.kind === 'module' && availableModules.has(id as DashboardViewModuleId)) {
      present.add(id);
      items.push({ kind: 'module', id: id as DashboardViewModuleId, hidden: candidate.hidden === true });
      continue;
    }

    if (candidate.kind !== 'heading') continue;

    if (candidate.builtIn === true && isBuiltInHeadingId(id) && knownHeadings.has(id)) {
      present.add(id);
      const textOverride = normalizeHeadingText(candidate.textOverride);
      items.push({
        kind: 'heading',
        id,
        builtIn: true,
        ...(textOverride ? { textOverride } : {}),
        hidden: candidate.hidden === true,
      });
      continue;
    }

    if (candidate.builtIn === false && isCustomHeadingId(id)) {
      const text = normalizeHeadingText(candidate.text);
      if (!text) continue;
      present.add(id);
      items.push({ kind: 'heading', id, builtIn: false, text, hidden: candidate.hidden === true });
    }
  }

  const fallbackItems = buildMixedItems(viewId, availableModuleIds, fallbackOrder, fallbackHiddenModules);
  for (let index = 0; index < fallbackItems.length; index += 1) {
    const item = fallbackItems[index];
    if (present.has(item.id)) continue;
    if (item.kind === 'heading' && item.builtIn) {
      const nextItem = fallbackItems[index + 1];
      const nextModuleIndex = nextItem?.kind === 'module'
        ? items.findIndex((candidate) => candidate.kind === 'module' && candidate.id === nextItem.id)
        : -1;
      if (nextModuleIndex >= 0) items.splice(nextModuleIndex, 0, item);
      else items.push(item);
      present.add(item.id);
    } else if (item.kind === 'module') {
      items.push(item);
      present.add(item.id);
    }
  }

  const moduleItems = items.filter((item): item is DashboardViewModuleLayoutItem => item.kind === 'module');
  if (moduleItems.length > 0 && moduleItems.every((item) => item.hidden)) {
    moduleItems[0].hidden = false;
  }

  return items;
}

function deriveModuleFields(layoutItems: readonly DashboardViewLayoutItem[]) {
  const moduleItems = layoutItems.filter(
    (item): item is DashboardViewModuleLayoutItem => item.kind === 'module',
  );
  return {
    moduleOrder: moduleItems.map((item) => item.id),
    hiddenModules: moduleItems.filter((item) => item.hidden).map((item) => item.id),
  };
}

function buildPreference(
  viewId: DashboardViewId,
  layoutItems: DashboardViewLayoutItem[],
  isCustomized: boolean,
  schemaVersion = 2,
): DashboardViewPreference {
  const { moduleOrder, hiddenModules } = deriveModuleFields(layoutItems);
  const safeHiddenModules = hiddenModules.length >= moduleOrder.length
    ? moduleOrder.slice(0, Math.max(moduleOrder.length - 1, 0))
    : hiddenModules;
  const safeHiddenSet = new Set(safeHiddenModules);
  const safeLayoutItems = layoutItems.map((item) => (
    item.kind === 'module'
      ? { ...item, hidden: safeHiddenSet.has(item.id) }
      : item
  ));

  return {
    viewId,
    moduleOrder,
    hiddenModules: safeHiddenModules,
    layoutItems: safeLayoutItems,
    schemaVersion,
    isCustomized,
  };
}

export function validateDashboardViewPreferenceInput(
  input: unknown,
  availableModuleIds: readonly DashboardViewModuleId[],
): DashboardViewPreference {
  if (!input || typeof input !== 'object') {
    throw new Error('dashboard_view_preferences_invalid_input');
  }

  if (availableModuleIds.length === 0) {
    throw new Error('dashboard_view_preferences_empty_catalog');
  }

  const candidate = input as Partial<DashboardViewPreferenceInput>;
  assertKnownView(candidate.viewId);
  const moduleOrderInput = candidate.moduleOrder ?? [];
  const hiddenModulesInput = candidate.hiddenModules ?? [];
  assertStringArray(moduleOrderInput, 'order');
  assertStringArray(hiddenModulesInput, 'hidden');

  if (moduleOrderInput.length === 0 && !Array.isArray(candidate.layoutItems)) {
    throw new Error('dashboard_view_preferences_invalid_order');
  }

  assertNoDuplicates(moduleOrderInput, 'order');
  assertNoDuplicates(hiddenModulesInput, 'hidden');
  assertKnownModules(moduleOrderInput, availableModuleIds, 'order');
  assertKnownModules(hiddenModulesInput, availableModuleIds, 'hidden');

  const moduleOrder = normalizeOrder(moduleOrderInput, availableModuleIds);
  const hiddenModules = normalizeHiddenModules(hiddenModulesInput, moduleOrder);
  const layoutItems = normalizeLayoutItems(
    candidate.layoutItems,
    candidate.viewId,
    availableModuleIds,
    moduleOrder,
    hiddenModules,
  );
  const derived = deriveModuleFields(layoutItems);

  if (derived.hiddenModules.length >= derived.moduleOrder.length) {
    throw new Error('dashboard_view_preferences_empty_visible');
  }

  return buildPreference(candidate.viewId, layoutItems, true, 2);
}

export function normalizeDashboardViewPreference(
  row: DashboardViewPreferenceRow | null | undefined,
  viewId: DashboardViewId,
  availableModuleIds: readonly DashboardViewModuleId[],
): DashboardViewPreference {
  const moduleOrder = normalizeOrder(row?.module_order, availableModuleIds);
  const hiddenModules = normalizeHiddenModules(row?.hidden_modules, moduleOrder);
  const layoutItems = normalizeLayoutItems(
    row?.layout_items,
    viewId,
    availableModuleIds,
    moduleOrder,
    hiddenModules,
  );
  const schemaVersion = row && Number.isInteger(row.schema_version) && (row.schema_version ?? 0) > 1
    ? row.schema_version!
    : 2;

  return buildPreference(viewId, layoutItems, Boolean(row), schemaVersion);
}

export function getVisibleDashboardViewModuleIds(
  preferences: DashboardViewPreference,
): DashboardViewModuleId[] {
  const hiddenModules = new Set(preferences.hiddenModules);
  const visibleModules = preferences.moduleOrder.filter((moduleId) => !hiddenModules.has(moduleId));

  return visibleModules.length > 0 ? visibleModules : preferences.moduleOrder.slice(0, 1);
}
