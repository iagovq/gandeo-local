export const DAIRY_LACTATION_STATUSES = ['active', 'dry', 'closed', 'cancelled'] as const;
export type DairyLactationStatus = (typeof DAIRY_LACTATION_STATUSES)[number];

export const MILK_RECORD_SCOPES = ['farm', 'tank', 'animal'] as const;
export type MilkRecordScope = (typeof MILK_RECORD_SCOPES)[number];

export const MILK_SHIFTS = ['morning', 'afternoon', 'night', 'daily', 'robotic', 'other'] as const;
export type MilkShift = (typeof MILK_SHIFTS)[number];

export const DAIRY_RECORD_STATUSES = ['draft', 'confirmed', 'cancelled'] as const;
export type DairyRecordStatus = (typeof DAIRY_RECORD_STATUSES)[number];

export const MILK_SAMPLE_CONTEXTS = [
  'quality_payment',
  'milk_recording',
  'farm_control',
  'delivery',
  'tank',
  'animal',
] as const;
export type MilkSampleContext = (typeof MILK_SAMPLE_CONTEXTS)[number];

export const INHIBITOR_STATUSES = ['negative', 'positive', 'inconclusive', 'not_tested'] as const;
export type InhibitorStatus = (typeof INHIBITOR_STATUSES)[number];

export const MILK_SETTLEMENT_LINE_TYPES = [
  'base',
  'fat_bonus',
  'protein_bonus',
  'quality_bonus',
  'volume_bonus',
  'penalty',
  'transport',
  'tax',
  'other',
] as const;
export type MilkSettlementLineType = (typeof MILK_SETTLEMENT_LINE_TYPES)[number];

export type DairyLactationWindow = {
  id: string;
  animalId: string;
  startDate: string;
  closedDate: string | null;
};

export type MilkProductionRecordLike = {
  id: string;
  recordDate: string;
  shift: MilkShift;
  scope: MilkRecordScope;
  liters: number;
  status: DairyRecordStatus;
};

export type MilkProductionAggregate = {
  liters: number | null;
  measuredLiters: number;
  tankDerivedLiters: number;
  individualEstimatedLiters: number;
  source: 'measured' | 'derived_from_tanks' | 'estimated_from_individual_controls' | 'mixed' | 'insufficient_data';
  coveredSlots: number;
  expectedSlots: number;
  coveragePercent: number;
};

export type TypedMilkSampleResult = {
  code: string;
  value: number;
  unit: string;
};

export type DairyTank = {
  id: string;
  farmId: string;
  name: string;
  identifier: string | null;
  capacityLiters: number;
  status: 'active' | 'archived';
  targetTemperatureC: number | null;
};

export type DairyLactation = {
  id: string;
  farmId: string;
  animalId: string;
  lactationNumber: number;
  startDate: string;
  dryDate: string | null;
  closedDate: string | null;
  status: DairyLactationStatus;
  notes: string | null;
};

export type MilkProductionRecord = MilkProductionRecordLike & {
  farmId: string;
  tankId: string | null;
  animalId: string | null;
  lactationId: string | null;
  source: 'manual' | 'csv' | 'document' | 'api_future';
};

export type MilkSample = {
  id: string;
  farmId: string;
  context: MilkSampleContext;
  sampledAt: string;
  sampleCode: string | null;
  laboratory: string | null;
  animalId: string | null;
  tankId: string | null;
  deliveryId: string | null;
  fatPercent: number | null;
  proteinPercent: number | null;
  lactosePercent: number | null;
  solidsNonFatPercent: number | null;
  caseinPercent: number | null;
  ureaMgDl: number | null;
  ph: number | null;
  bhbMmolL: number | null;
  somaticCellsPerMl: number | null;
  bacteriaCfuPerMl: number | null;
  freezingPointC: number | null;
  inhibitorsStatus: InhibitorStatus;
  otherResults: TypedMilkSampleResult[];
  status: DairyRecordStatus;
};

export type MilkExclusionPeriod = {
  id: string;
  farmId: string;
  animalId: string;
  startsAt: string;
  expectedEndsAt: string | null;
  actualEndsAt: string | null;
  origin: 'treatment' | 'udder_health' | 'manual' | 'other';
  reason: string;
  destination: 'discarded' | 'separated' | 'other';
  status: 'active' | 'completed' | 'cancelled';
};

export type DairyOperationsSnapshot = {
  tanks: DairyTank[];
  lactations: DairyLactation[];
  production: MilkProductionRecord[];
  samples: MilkSample[];
  exclusions: MilkExclusionPeriod[];
  summary: {
    production: MilkProductionAggregate;
    cowsInMilk: number;
    activeExclusions: number;
    latestSample: MilkSample | null;
  };
};

export type DairyAnimalSnapshot = {
  activeLactation: { lactationNumber: number; startDate: string } | null;
  productionLiters30Days: number;
  activeExclusions: number;
};

export type MilkDelivery = {
  id: string;
  farmId: string;
  collectedAt: string;
  liters: number;
  buyerContactId: string | null;
  tankIds: string[];
  receiptNumber: string | null;
  temperatureC: number | null;
  operatorName: string | null;
  tankerIdentifier: string | null;
  visualInspection: string | null;
  cleaningRecord: string | null;
  sampleTaken: boolean | null;
  samplerReference: string | null;
  inhibitorsStatus: InhibitorStatus;
  rejectionReason: string | null;
  status: 'planned' | 'collected' | 'rejected' | 'cancelled';
};

export type MilkSettlement = {
  id: string;
  farmId: string;
  buyerContactId: string | null;
  periodStart: string;
  periodEnd: string;
  settledLiters: number;
  totalAmount: number;
  effectivePricePerLiter: number;
  transactionId: string | null;
  status: DairyRecordStatus;
};

export type MilkContract = {
  id: string;
  farmId: string;
  buyerContactId: string | null;
  status: 'draft' | 'active' | 'expired' | 'terminated' | 'cancelled';
  validFrom: string | null;
  validTo: string | null;
  priceType: 'fixed' | 'variable' | 'mixed' | null;
};

export type DairyCommercialSnapshot = {
  tanks: DairyTank[];
  deliveries: MilkDelivery[];
  settlements: MilkSettlement[];
  contracts: MilkContract[];
  nextContractExpiry: string | null;
};
