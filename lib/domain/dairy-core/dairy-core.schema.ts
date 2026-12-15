import {
  INHIBITOR_STATUSES,
  MILK_RECORD_SCOPES,
  MILK_SAMPLE_CONTEXTS,
  MILK_SETTLEMENT_LINE_TYPES,
  MILK_SHIFTS,
  type InhibitorStatus,
  type MilkRecordScope,
  type MilkSampleContext,
  type MilkSettlementLineType,
  type MilkShift,
} from './dairy-core.types.ts';

export const isMilkRecordScope = (value: unknown): value is MilkRecordScope =>
  typeof value === 'string' && MILK_RECORD_SCOPES.includes(value as MilkRecordScope);

export const isMilkShift = (value: unknown): value is MilkShift =>
  typeof value === 'string' && MILK_SHIFTS.includes(value as MilkShift);

export const isMilkSampleContext = (value: unknown): value is MilkSampleContext =>
  typeof value === 'string' && MILK_SAMPLE_CONTEXTS.includes(value as MilkSampleContext);

export const isInhibitorStatus = (value: unknown): value is InhibitorStatus =>
  typeof value === 'string' && INHIBITOR_STATUSES.includes(value as InhibitorStatus);

export const isMilkSettlementLineType = (value: unknown): value is MilkSettlementLineType =>
  typeof value === 'string'
  && MILK_SETTLEMENT_LINE_TYPES.includes(value as MilkSettlementLineType);
