import type { BillingFeature } from '@/lib/billing/plan-catalog';
import type { FarmProductCapabilities } from '@/lib/domain/production-profile/production-profile.types';

export const DASHBOARD_VIEW_IDS = ['overview', 'animals', 'economy', 'tools'] as const;

export type DashboardViewId = (typeof DASHBOARD_VIEW_IDS)[number];
export type DashboardViewIdInput = string;

export const DASHBOARD_VIEW_MODULE_IDS = {
  overview: [
    'kpi-animals',
    'kpi-economy',
    'kpi-documents',
    'kpi-lots',
    'kpi-health',
    'kpi-reproduction',
    'kpi-weights',
    'kpi-profitability',
    'economic-evolution',
    'alerts',
    'animal-distribution',
    'expenses-by-category',
    'documents-by-type',
    'recent-activity',
    'calendar',
    'dairy-production',
    'dairy-quality',
    'dairy-withdrawals',
  ],
  animals: ['census', 'dairy-operations', 'health', 'reproduction', 'udder-health', 'dairy-analytics', 'weights', 'alerts'],
  economy: [
    'movements',
    'milk-commercial',
    'dairy-margin',
    'dairy-forecast',
    'dairy-processing',
    'financial-health',
    'production-costs',
    'profitability',
    'feed',
    'market-valuation',
    'closing',
  ],
  tools: ['documents', 'subsidies', 'pastures', 'cuaderno', 'reports'],
} as const;

export type DashboardViewModuleId =
  (typeof DASHBOARD_VIEW_MODULE_IDS)[DashboardViewId][number];

export const DASHBOARD_VIEW_HEADING_IDS = [
  'animals-operations',
  'tools-documents',
  'tools-subsidies',
  'tools-tools',
  'tools-cuaderno',
  'tools-reports',
] as const;

export type DashboardViewHeadingId = (typeof DASHBOARD_VIEW_HEADING_IDS)[number];

export type DashboardViewModuleLayoutItem = {
  kind: 'module';
  id: DashboardViewModuleId;
  hidden: boolean;
};

export type DashboardViewBuiltInHeadingLayoutItem = {
  kind: 'heading';
  id: DashboardViewHeadingId;
  builtIn: true;
  textOverride?: string;
  hidden: boolean;
};

export type DashboardViewCustomHeadingLayoutItem = {
  kind: 'heading';
  id: `custom-heading:${string}`;
  builtIn: false;
  text: string;
  hidden: boolean;
};

export type DashboardViewLayoutItem =
  | DashboardViewModuleLayoutItem
  | DashboardViewBuiltInHeadingLayoutItem
  | DashboardViewCustomHeadingLayoutItem;

export type DashboardViewHeadingCatalogEntry = {
  id: DashboardViewHeadingId;
  beforeModuleId: DashboardViewModuleId;
};

export type DashboardViewLayoutCatalog = {
  headings: readonly DashboardViewHeadingCatalogEntry[];
  headingIds: readonly DashboardViewHeadingId[];
  defaultItems: DashboardViewLayoutItem[];
};

export type DashboardViewFeatureFlags = Pick<
  Record<BillingFeature, boolean>,
  'animal_profit' | 'operational_reports' | 'pastures' | 'professional_finance'
>;

export type DashboardViewProductCapabilities = Pick<
  FarmProductCapabilities,
  | 'beefMarketValuation'
  | 'milkProduction'
  | 'milkQuality'
  | 'milkCommercial'
  | 'milkWithdrawals'
  | 'udderHealth'
  | 'dairyAnalytics'
  | 'dairyForecast'
  | 'dairyProcessing'
>;

export type DashboardViewModuleAvailability = {
  id: DashboardViewModuleId;
  feature?: BillingFeature;
};

export type DashboardViewPreferenceInput = {
  viewId: DashboardViewIdInput;
  moduleOrder: string[];
  hiddenModules: string[];
  layoutItems?: unknown[];
};

export type DashboardViewPreferenceRow = {
  view_id: string | null;
  module_order: string[] | null;
  hidden_modules: string[] | null;
  layout_items: unknown[] | null;
  schema_version: number | null;
};

export type DashboardViewPreference = {
  viewId: DashboardViewId;
  moduleOrder: DashboardViewModuleId[];
  hiddenModules: DashboardViewModuleId[];
  layoutItems: DashboardViewLayoutItem[];
  schemaVersion: number;
  isCustomized: boolean;
};
