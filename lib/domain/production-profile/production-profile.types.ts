import type { BillingFeature } from '../../billing/plan-catalog';
import type { FarmType } from '../farms/farm.types';

export const MILK_RECORDING_MODES = ['farm_total', 'tank', 'individual', 'hybrid'] as const;
export type MilkRecordingMode = (typeof MILK_RECORDING_MODES)[number];

export const MILK_UNITS = ['l'] as const;
export type MilkUnit = (typeof MILK_UNITS)[number];

export type FarmProductionSettings = {
  farmId?: string;
  dairyProcessingEnabled: boolean;
  milkRecordingMode: MilkRecordingMode;
  defaultMilkUnit: MilkUnit;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type FarmProductionSettingsInput = Partial<
  Pick<
    FarmProductionSettings,
    'dairyProcessingEnabled' | 'milkRecordingMode' | 'defaultMilkUnit'
  >
>;

export type FarmProductEntitlements = Pick<
  Record<BillingFeature, boolean>,
  'animal_profit' | 'pastures' | 'professional_finance'
>;

export type FarmProductCapabilities = {
  coreLivestock: true;
  documents: true;
  economy: true;
  feed: true;
  cuaderno: true;
  pastures: boolean;
  professionalFinance: boolean;
  beefMarketValuation: boolean;
  animalProfit: boolean;
  milkProduction: boolean;
  milkQuality: boolean;
  milkCommercial: boolean;
  milkWithdrawals: boolean;
  udderHealth: boolean;
  dairyAnalytics: boolean;
  dairyForecast: boolean;
  dairyProcessing: boolean;
};

export type FarmProductCapabilitiesInput = {
  farmType: FarmType;
  settings: FarmProductionSettings;
  entitlements: FarmProductEntitlements;
};
