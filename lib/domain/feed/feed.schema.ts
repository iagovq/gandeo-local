import {
  feedMovementTypes,
  feedProductCategories,
  type CreateFeedMovementInput,
  type CreateFeedProductInput,
  type FeedMovementType,
  type FeedProductCategory,
} from '@/lib/domain/feed/feed.types';

function normalizeOptionalText(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function normalizeRequiredText(value: string | null | undefined, errorCode: string) {
  const normalized = normalizeOptionalText(value);

  if (!normalized) {
    throw new Error(errorCode);
  }

  return normalized;
}

function normalizePositiveAmount(value: string | null | undefined, errorCode: string) {
  const normalized = normalizeOptionalText(value?.replace(',', '.'));

  if (!normalized) {
    throw new Error(errorCode);
  }

  const amount = Number(normalized);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(errorCode);
  }

  return amount.toFixed(2);
}

function normalizeNonNegativeAmount(value: string | null | undefined) {
  const normalized = normalizeOptionalText(value?.replace(',', '.'));

  if (!normalized) {
    return null;
  }

  const amount = Number(normalized);

  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error('feed_consumption_invalid');
  }

  return amount.toFixed(2);
}

function normalizeDate(value: string | null | undefined) {
  const normalized = normalizeOptionalText(value);

  if (!normalized) {
    return null;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw new Error('feed_date_invalid');
  }

  return normalized;
}

function normalizeMovementType(value: string | null | undefined): FeedMovementType {
  return feedMovementTypes.includes(value as FeedMovementType)
    ? (value as FeedMovementType)
    : 'in';
}

function normalizeProductCategory(value: string | null | undefined): FeedProductCategory {
  return feedProductCategories.includes(value as FeedProductCategory)
    ? value as FeedProductCategory
    : 'other';
}

export function normalizeCreateFeedProductInput(input: CreateFeedProductInput) {
  return {
    farmId: normalizeRequiredText(input.farmId, 'feed_farm_required'),
    name: normalizeRequiredText(input.name, 'feed_name_required'),
    category: normalizeProductCategory(input.category),
    supplierName: normalizeOptionalText(input.supplierName),
    dailyConsumptionKg: normalizeNonNegativeAmount(input.dailyConsumptionKg),
    notes: normalizeOptionalText(input.notes),
  };
}

export function normalizeCreateFeedMovementInput(input: CreateFeedMovementInput) {
  return {
    farmId: normalizeRequiredText(input.farmId, 'feed_farm_required'),
    productId: normalizeRequiredText(input.productId, 'feed_product_required'),
    type: normalizeMovementType(input.type),
    quantityKg: normalizePositiveAmount(input.quantityKg, 'feed_quantity_invalid'),
    movementDate: normalizeDate(input.movementDate),
    notes: normalizeOptionalText(input.notes),
    unitCostEur: normalizeNonNegativeAmount(input.unitCostEur),
  };
}
