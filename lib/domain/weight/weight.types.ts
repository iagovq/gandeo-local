// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Weight Domain Types — Pesadas y curvas de crecimiento
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type WeightSource = 'manual' | 'scale' | 'estimate';

export type WeightRecord = {
  id: string;
  farmId: string;
  animalId: string;
  weightKg: number;
  weightDate: string;
  source: WeightSource;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type WeightRecordWithAnimal = WeightRecord & {
  animal: { earTag: string; name: string | null; sex: string };
};

export type CreateWeightInput = {
  animalId: string;
  weightKg: number;
  weightDate: string;
  source?: WeightSource;
  notes?: string;
  auditSource?: 'manual' | 'gandino';
};

export type UpdateWeightInput = Partial<CreateWeightInput>;

export type WeightTrend = {
  recordId: string;
  animalId: string;
  earTag: string;
  name: string | null;
  latestWeight: number;
  latestDate: string;
  previousWeight: number | null;
  previousDate: string | null;
  changeKg: number | null;
  changePercent: number | null;
};

export type ADGCalculation = {
  animalId: string;
  earTag: string;
  startWeight: number;
  startDate: string;
  endWeight: number;
  endDate: string;
  daysElapsed: number;
  totalGain: number;
  adg: number; // kg/day
};
