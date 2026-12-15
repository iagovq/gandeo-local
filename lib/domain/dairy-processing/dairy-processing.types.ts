export const DAIRY_PRODUCT_CATEGORIES = [
  'milk',
  'cheese',
  'yogurt',
  'kefir',
  'butter',
  'cream',
  'ice_cream',
  'curd',
  'whey',
  'other',
] as const;
export type DairyProductCategory = (typeof DAIRY_PRODUCT_CATEGORIES)[number];
export const DAIRY_PRODUCT_UNITS = ['kg', 'l', 'unit'] as const;
export type DairyProductUnit = (typeof DAIRY_PRODUCT_UNITS)[number];

export type DairyProduct = {
  id: string;
  farmId: string;
  name: string;
  category: DairyProductCategory;
  baseUnit: DairyProductUnit;
  active: boolean;
  notes: string | null;
};

export type DairyBatchMilkInput = {
  id?: string;
  liters: number;
  sourceKind?: 'tank' | 'delivery' | 'production_record' | 'manual';
  tankId?: string | null;
  deliveryId?: string | null;
  productionRecordId?: string | null;
  sourceReference?: string | null;
  collectedAt?: string | null;
  containsExcludedMilk: boolean;
};

export type DairyBatchIngredient = {
  id?: string;
  name: string;
  quantity: number;
  unit: 'kg' | 'g' | 'l' | 'ml' | 'unit';
  supplierLot?: string | null;
};

export type DairyBatchOutput = {
  id?: string;
  productId: string;
  lotCode: string;
  quantity: number;
  unit: DairyProductUnit;
  destination?: 'stock' | 'sold' | 'internal' | 'waste' | 'other';
  bestBeforeDate?: string | null;
};

export type DairyBatch = {
  id: string;
  farmId: string;
  productId: string;
  batchCode: string;
  startedAt: string;
  completedAt: string | null;
  status: 'draft' | 'in_progress' | 'completed' | 'cancelled' | 'withdrawn';
  processNotes: string | null;
  withdrawalReason: string | null;
  milkInputs: DairyBatchMilkInput[];
  ingredients: DairyBatchIngredient[];
  outputs: DairyBatchOutput[];
};

export type DairyInventoryMovement = {
  id: string;
  farmId: string;
  productId: string;
  batchId: string | null;
  outputId: string | null;
  movementType: 'production' | 'sale' | 'own_use' | 'sample' | 'loss' | 'discard' | 'adjustment_in' | 'adjustment_out' | 'return' | 'withdrawal';
  quantity: number;
  unit: DairyProductUnit;
  occurredAt: string;
  destination: string | null;
  adjustmentReason: string | null;
  allowsNegativeStock: boolean;
};

export type DairyMilkSource = {
  id: string;
  recordDate: string;
  liters: number;
  scope: 'farm' | 'tank' | 'animal';
  animalId: string | null;
};

export type DairyProcessingSnapshot = {
  products: DairyProduct[];
  batches: DairyBatch[];
  movements: DairyInventoryMovement[];
  milkSources: DairyMilkSource[];
  stockByProduct: Record<string, number>;
  stockByOutput: Record<string, number>;
};
