import {
  MILK_RECORDING_MODES,
  MILK_UNITS,
  type MilkRecordingMode,
  type MilkUnit,
} from './production-profile.types.ts';

export function isMilkRecordingMode(value: unknown): value is MilkRecordingMode {
  return typeof value === 'string' && MILK_RECORDING_MODES.includes(value as MilkRecordingMode);
}

export function isMilkUnit(value: unknown): value is MilkUnit {
  return typeof value === 'string' && MILK_UNITS.includes(value as MilkUnit);
}
