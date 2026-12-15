import {
  productionCostCategories,
  productionCostDataQualities,
  type ProductionCostAutomaticCost,
  type ProductionCostDataQuality,
  type ProductionCostEntry,
  type ProductionCostMetrics,
  type ProductionCostProfile,
} from './production-costs.types.ts';

export function isProductionCostCategory(value: string): value is (typeof productionCostCategories)[number] {
  return productionCostCategories.includes(value as (typeof productionCostCategories)[number]);
}

export function isProductionCostDataQuality(value: string): value is ProductionCostDataQuality {
  return productionCostDataQualities.includes(value as ProductionCostDataQuality);
}

export function normalizeProductionCostAmount(value: string | number | null | undefined) {
  const normalized = String(value ?? '').trim().replace(',', '.');
  const amount = Number(normalized);

  if (!normalized || !Number.isFinite(amount) || amount <= 0) {
    throw new Error('production_cost_amount_invalid');
  }

  return Math.round(amount * 100);
}

export function normalizeProductionCostInteger(value: string | number | null | undefined, field: string) {
  if (value === null || value === undefined || String(value).trim() === '') {
    return null;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`production_cost_${field}_invalid`);
  }

  return parsed;
}

export function normalizeProductionCostDecimal(value: string | number | null | undefined, field: string) {
  if (value === null || value === undefined || String(value).trim() === '') {
    return null;
  }

  const parsed = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`production_cost_${field}_invalid`);
  }

  return parsed;
}

export function normalizeProductionCostYear(value: string | number | null | undefined) {
  const year = Number(value);
  if (!Number.isInteger(year) || year < 2000 || year > 2200) {
    throw new Error('production_cost_year_invalid');
  }

  return year;
}

export function normalizeProductionCostDate(value: string | null | undefined) {
  const normalized = value?.trim() || null;
  if (normalized && !/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw new Error('production_cost_date_invalid');
  }

  return normalized;
}

export function categoryFromTransactionCategory(category: string): (typeof productionCostCategories)[number] {
  switch (category) {
    case 'feed':
      return 'feed';
    case 'veterinary':
    case 'medicine':
      return 'health';
    case 'machinery':
      return 'machinery';
    case 'fuel':
      return 'energy';
    case 'transport':
      return 'machinery';
    case 'insurance':
      return 'facilities';
    case 'administration':
      return 'finance';
    default:
      return 'other';
  }
}

function sumCents(values: number[]) {
  return values.reduce((sum, value) => sum + Math.max(0, Math.round(value)), 0);
}

function divideCents(totalCents: number, denominator: number | null | undefined) {
  if (!denominator || denominator <= 0) {
    return null;
  }

  return Math.round(totalCents / denominator);
}

export function calculateProductionCostQuality(
  profile: Pick<ProductionCostProfile, 'inputQuality'> | null,
  entries: Pick<ProductionCostEntry, 'dataQuality'>[],
  hasAutomaticCosts = false,
): ProductionCostDataQuality {
  if (!profile || (entries.length === 0 && !hasAutomaticCosts) || profile.inputQuality === 'incomplete') {
    return 'incomplete';
  }

  if (
    profile.inputQuality === 'estimated' ||
    entries.some((entry) => entry.dataQuality === 'estimated' || entry.dataQuality === 'incomplete')
  ) {
    return 'estimated';
  }

  return 'confirmed';
}

export function calculateProductionCostMetrics(input: {
  profile: ProductionCostProfile | null;
  entries: Pick<ProductionCostEntry, 'amountCents' | 'dataQuality'>[];
  automaticCosts?: Pick<ProductionCostAutomaticCost, 'amountCents'>[];
}): ProductionCostMetrics {
  const manualCostCents = sumCents(input.entries.map((entry) => entry.amountCents));
  const confirmedTransactionCostCents = sumCents((input.automaticCosts ?? []).map((cost) => cost.amountCents));
  const totalCostCents = manualCostCents + confirmedTransactionCostCents;
  const profile = input.profile;

  return {
    totalCostCents,
    manualCostCents,
    confirmedTransactionCostCents,
    costPerAnimalCents: divideCents(totalCostCents, profile?.productionAnimals),
    costPerLotCents: divideCents(totalCostCents, profile?.productionLots),
    costPerLiveKgCents: divideCents(totalCostCents, profile?.liveWeightKg),
    costPerCarcassKgCents: divideCents(totalCostCents, profile?.carcassWeightKg),
    minimumLivePriceCents: divideCents(totalCostCents, profile?.liveWeightKg),
    minimumCarcassPriceCents: divideCents(totalCostCents, profile?.carcassWeightKg),
    quality: calculateProductionCostQuality(profile, input.entries, (input.automaticCosts ?? []).length > 0),
  };
}

export function aggregateAutomaticProductionCosts(input: Array<{
  category: string;
  amountCents: number;
}>) {
  const grouped = new Map<string, { amountCents: number; transactionCount: number }>();

  for (const item of input) {
    const category = categoryFromTransactionCategory(item.category);
    const current = grouped.get(category) ?? { amountCents: 0, transactionCount: 0 };
    current.amountCents += Math.max(0, Math.round(item.amountCents));
    current.transactionCount += 1;
    grouped.set(category, current);
  }

  return Array.from(grouped.entries())
    .map(([category, values]): ProductionCostAutomaticCost => ({ category: category as ProductionCostAutomaticCost['category'], ...values }))
    .sort((a, b) => b.amountCents - a.amountCents);
}
