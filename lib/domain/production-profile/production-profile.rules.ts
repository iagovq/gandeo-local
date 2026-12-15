import type { FarmType } from '../farms/farm.types';
import { isMilkRecordingMode, isMilkUnit } from './production-profile.schema.ts';
import type {
  FarmProductCapabilities,
  FarmProductCapabilitiesInput,
  FarmProductionSettings,
  FarmProductionSettingsInput,
} from './production-profile.types';

export function getDefaultProductionSettings(
  farmType: FarmType,
): FarmProductionSettings {
  return {
    dairyProcessingEnabled: false,
    milkRecordingMode: farmType === 'dairy_cattle' ? 'hybrid' : 'farm_total',
    defaultMilkUnit: 'l',
  };
}

export function normalizeFarmProductionSettings(
  input: FarmProductionSettingsInput,
  farmType: FarmType = 'beef_cattle',
): FarmProductionSettings {
  const defaults = getDefaultProductionSettings(farmType);
  const milkRecordingMode = input.milkRecordingMode ?? defaults.milkRecordingMode;
  const defaultMilkUnit = input.defaultMilkUnit ?? defaults.defaultMilkUnit;

  if (!isMilkRecordingMode(milkRecordingMode)) {
    throw new Error('farm_milk_recording_mode_invalid');
  }

  if (!isMilkUnit(defaultMilkUnit)) {
    throw new Error('farm_default_milk_unit_invalid');
  }

  return {
    dairyProcessingEnabled: input.dairyProcessingEnabled === true,
    milkRecordingMode,
    defaultMilkUnit,
  };
}

export function getFarmProductCapabilities({
  farmType,
  settings,
  entitlements,
}: FarmProductCapabilitiesInput): FarmProductCapabilities {
  const isDairy = farmType === 'dairy_cattle';

  return {
    coreLivestock: true,
    documents: true,
    economy: true,
    feed: true,
    cuaderno: true,
    pastures: entitlements.pastures,
    professionalFinance: entitlements.professional_finance,
    beefMarketValuation: !isDairy,
    animalProfit: entitlements.animal_profit,
    milkProduction: isDairy,
    milkQuality: isDairy,
    milkCommercial: isDairy,
    milkWithdrawals: isDairy,
    udderHealth: isDairy,
    dairyAnalytics: isDairy,
    dairyForecast: isDairy,
    dairyProcessing: isDairy && settings.dairyProcessingEnabled,
  };
}
