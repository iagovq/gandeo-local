import type { MilkProductionRecordLike } from '../dairy-core/dairy-core.types';

export type DairyProductionAnalytics = {
  average7DaysLiters: number | null;
  average30DaysLiters: number | null;
  observedPeak: { date: string; liters: number } | null;
  coverage7DaysPercent: number;
  coverage30DaysPercent: number;
  missingDates: string[];
  status: 'available' | 'insufficient_data';
};

export type LactationCurvePoint = {
  period: number;
  daysInMilkStart: number;
  averageLiters: number;
  observations: number;
  source: 'measured';
};

export type RateWithDenominator = {
  numerator: number;
  denominator: number;
  percent: number | null;
  status: 'available' | 'insufficient_data';
};

export type DairyMargin = {
  revenueCents: number;
  costCents: number;
  marginCents: number;
  marginCentsPerLiter: number | null;
  status: 'available' | 'insufficient_data';
};

export type DairyAnalyticsSnapshot = {
  production: DairyProductionAnalytics;
  margin: DairyMargin;
  confirmedRecords: MilkProductionRecordLike[];
};

export type UdderHealthEvent = {
  id: string;
  farmId: string;
  animalId: string;
  occurredAt: string;
  eventKind: 'clinical_mastitis' | 'subclinical_indicator' | 'injury' | 'edema' | 'other';
  quarter: 'front_left' | 'front_right' | 'rear_left' | 'rear_right' | 'multiple' | 'unknown' | null;
  severity: 'mild' | 'moderate' | 'severe' | 'unknown';
  observations: string;
  status: 'open' | 'monitoring' | 'resolved' | 'cancelled';
  evidenceLevel: 'observed';
  clinicalBoundary: 'not_a_diagnosis';
};

export type DairyForecastSnapshot = {
  id: string;
  farmId: string;
  fiscalYear: number;
  scenario: 'conservative' | 'base' | 'favorable';
  forecastInput: Record<string, unknown>;
  forecastOutput: Record<string, unknown>;
  engineVersion: string;
  status: 'draft' | 'confirmed' | 'cancelled';
  createdAt: string;
};

export type DairyAdvancedSnapshot = {
  analytics: DairyAnalyticsSnapshot;
  udderHealthEvents: UdderHealthEvent[];
  forecasts: DairyForecastSnapshot[];
};
