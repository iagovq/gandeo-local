export const feedMovementTypes = ['in', 'out', 'adjustment'] as const;
export const feedProductCategories = ['pasture', 'hay', 'grass_silage', 'corn_silage', 'concentrate', 'mineral', 'supplement', 'water', 'other'] as const;

export const feedFrequencies = ['daily', 'weekly', 'as_needed', 'one_off'] as const;
export const feedQuantityScopes = ['animal', 'lot', 'intake'] as const;
export const feedQuantityUnits = ['kg', 'g', 'l', 'unit'] as const;

export type FeedMovementType = (typeof feedMovementTypes)[number];
export type FeedProductCategory = (typeof feedProductCategories)[number];

export const feedPlanStages = [
  'calf',
  'heifer',
  'nurse',
  'breeding_female',
  'fattening',
  'maintenance',
  'lactating',
  'dry_cow',
  'transition',
  'dairy_calf',
  'custom',
] as const;

export type FeedPlanStage = (typeof feedPlanStages)[number];

export type FeedPlanLine = {
  id: string;
  farmId: string;
  feedPlanId: string;
  feedProductId: string;
  productName: string | null;
  quantityKgPerDay: string | null;
  quantityUnit: 'kg' | 'g' | 'l' | 'unit';
  frequency: 'daily' | 'weekly' | 'as_needed' | 'one_off';
  quantityScope: 'animal' | 'lot' | 'intake';
  schedule: string | null;
  optional: boolean;
  notes: string | null;
};

export type FeedPlan = {
  id: string;
  farmId: string;
  name: string;
  stage: FeedPlanStage;
  active: boolean;
  notes: string | null;
  lines: FeedPlanLine[];
};

export type AnimalFeedAssignment = {
  id: string;
  farmId: string;
  feedPlanId: string;
  feedPlanName: string | null;
  animalId: string;
  animalLabel: string | null;
  startDate: string;
  endDate: string | null;
};

export type FeedPlanLotAssignment = {
  id: string;
  farmId: string;
  feedPlanId: string;
  feedPlanName: string | null;
  lotId: string;
  lotName: string | null;
  startDate: string;
  endDate: string | null;
};

export type AnimalFeedOverride = {
  id: string;
  farmId: string;
  animalId: string;
  animalLabel: string | null;
  feedProductId: string;
  productName: string | null;
  startDate: string;
  endDate: string | null;
  quantityKgPerDay: string;
  reason: string | null;
};

export type AnimalFeedRecord = {
  id: string;
  farmId: string;
  animalId: string;
  feedProductId: string | null;
  productNameSnapshot: string | null;
  recordDate: string;
  quantityKg: string | null;
  optionCode: string | null;
  notes: string | null;
};

export type FeedTimelineEntry = {
  id: string;
  animalId: string;
  source: 'lot_assignment' | 'animal_assignment' | 'override' | 'record';
  date: string;
  endDate: string | null;
  title: string;
  productName: string | null;
  quantityKg: string | null;
  quantityUnit: FeedPlanLine['quantityUnit'];
  notes: string | null;
  active: boolean;
};

export type AnimalFeedOverview = {
  assignments: AnimalFeedAssignment[];
  lotAssignments: FeedPlanLotAssignment[];
  overrides: AnimalFeedOverride[];
  records: AnimalFeedRecord[];
  timeline: FeedTimelineEntry[];
};

export interface FeedProduct {
  id: string;
  farmId: string;
  name: string;
  category: FeedProductCategory;
  supplierName: string | null;
  unit: 'kg';
  dailyConsumptionKg: string | null;
  notes: string | null;
  stockKg: number;
  estimatedDaysRemaining: number | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface FeedStockMovement {
  id: string;
  farmId: string;
  productId: string;
  transactionId: string | null;
  type: FeedMovementType;
  quantityKg: string;
  movementDate: string;
  notes: string | null;
  unitCostEur: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFeedProductInput {
  farmId: string;
  name: string;
  category?: string | null;
  supplierName?: string | null;
  dailyConsumptionKg?: string | null;
  notes?: string | null;
}

export interface CreateFeedMovementInput {
  farmId: string;
  productId: string;
  type: string;
  quantityKg: string;
  movementDate?: string | null;
  notes?: string | null;
  unitCostEur?: string | null;
}

export interface CreateFeedPlanInput {
  farmId: string;
  name: string;
  stage: FeedPlanStage;
  notes?: string | null;
}

export interface CreateFeedPlanLineInput {
  farmId: string;
  feedPlanId: string;
  feedProductId: string;
  quantityKgPerDay?: string | null;
  quantityUnit?: FeedPlanLine['quantityUnit'];
  frequency?: FeedPlanLine['frequency'];
  quantityScope?: FeedPlanLine['quantityScope'];
  schedule?: string | null;
  optional?: boolean;
  notes?: string | null;
}

export interface AssignFeedPlanInput {
  farmId: string;
  feedPlanId: string;
  animalId?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  replaceExisting?: boolean;
}

export interface AssignFeedPlanToLotInput {
  farmId: string;
  feedPlanId: string;
  lotId: string;
  startDate?: string | null;
  endDate?: string | null;
  replaceExisting?: boolean;
}

export interface CreateAnimalFeedOverrideInput {
  farmId: string;
  animalId: string;
  feedProductId: string;
  startDate?: string | null;
  endDate?: string | null;
  quantityKgPerDay: string;
  reason?: string | null;
}

export interface CreateAnimalFeedRecordInput {
  farmId: string;
  animalId: string;
  feedProductId?: string | null;
  recordDate?: string | null;
  quantityKg?: string | null;
  optionCode?: string | null;
  notes?: string | null;
}
