export const productionCostCategories = [
  'feed',
  'health',
  'labour',
  'machinery',
  'facilities',
  'land',
  'energy',
  'finance',
  'other',
] as const;

export type ProductionCostCategory = (typeof productionCostCategories)[number];

export const productionCostDataQualities = ['confirmed', 'estimated', 'incomplete'] as const;
export type ProductionCostDataQuality = (typeof productionCostDataQualities)[number];

export type ProductionCostProfile = {
  id: string | null;
  farmId: string;
  periodYear: number;
  ownerCount: number | null;
  workerCount: number | null;
  usableAgriculturalAreaHa: number | null;
  investmentAmountCents: number | null;
  productionAnimals: number | null;
  productionLots: number | null;
  liveWeightKg: number | null;
  carcassWeightKg: number | null;
  inputQuality: ProductionCostDataQuality;
  notes: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type ProductionCostEntry = {
  id: string;
  farmId: string;
  periodYear: number;
  category: ProductionCostCategory;
  description: string;
  amountCents: number;
  dataQuality: ProductionCostDataQuality;
  entryDate: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ProductionCostAutomaticCost = {
  category: ProductionCostCategory;
  amountCents: number;
  transactionCount: number;
};

export type ProductionCostMetrics = {
  totalCostCents: number;
  manualCostCents: number;
  confirmedTransactionCostCents: number;
  costPerAnimalCents: number | null;
  costPerLotCents: number | null;
  costPerLiveKgCents: number | null;
  costPerCarcassKgCents: number | null;
  minimumLivePriceCents: number | null;
  minimumCarcassPriceCents: number | null;
  quality: ProductionCostDataQuality;
};

export type ProductionCostSnapshot = {
  profile: ProductionCostProfile | null;
  entries: ProductionCostEntry[];
  automaticCosts: ProductionCostAutomaticCost[];
  metrics: ProductionCostMetrics;
};

export type ProductionCostComparisonLine = {
  farmId: string;
  farmName: string;
  totalCostCents: number;
  costPerAnimalCents: number | null;
  costPerLiveKgCents: number | null;
  costPerCarcassKgCents: number | null;
  minimumLivePriceCents: number | null;
  quality: ProductionCostDataQuality;
};
