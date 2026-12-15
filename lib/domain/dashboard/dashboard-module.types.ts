export const DASHBOARD_MODULE_IDS = ['home', 'animals', 'economy', 'tools'] as const;

export type DashboardModuleId = (typeof DASHBOARD_MODULE_IDS)[number];

export const DEFAULT_DASHBOARD_MODULE_ORDER: readonly DashboardModuleId[] = [
  'home',
  'animals',
  'economy',
  'tools',
];

export type DashboardModulePreferenceInput = {
  moduleOrder: string[];
  hiddenModules: string[];
};

export type DashboardModulePreferenceRow = {
  module_order: string[] | null;
  hidden_modules: string[] | null;
  schema_version: number | null;
};

export type DashboardModulePreference = {
  moduleOrder: DashboardModuleId[];
  hiddenModules: DashboardModuleId[];
  schemaVersion: number;
  isCustomized: boolean;
};
