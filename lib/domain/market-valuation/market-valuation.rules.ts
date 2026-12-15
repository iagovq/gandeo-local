import type { MarketClassification } from '../market-data/market-data.types';
import type {
  AnimalMarketValue,
  CommercialStage,
  MarketConfidence,
  ValuationQuote,
} from './market-valuation.types';

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function ageInDays(date: string | null | undefined, now: Date) {
  const parsed = parseDate(date);
  return parsed ? Math.max(0, Math.floor((now.getTime() - parsed.getTime()) / DAY_MS)) : null;
}

function round(value: number, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function clampYield(value: number) {
  return Math.min(70, Math.max(40, value));
}

function normalizeBreed(value: string | null) {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
}

export function suggestCommercialStage(input: {
  birthDate: string | null;
  latestWeightKg: number | null;
  now: Date;
}) {
  const days = ageInDays(input.birthDate, input.now);
  let stage: CommercialStage;
  let classification: MarketClassification = null;
  let reason: string;
  if (days != null && days <= 90) {
    stage = 'rearing_lactating';
    reason = 'age_up_to_90_days';
  } else if (days != null && days <= 180) {
    stage = 'rearing_weaned';
    reason = 'age_91_to_180_days';
  } else if (days != null || (input.latestWeightKg != null && input.latestWeightKg >= 200)) {
    stage = 'carcass';
    classification = 'R';
    reason = days != null ? 'age_over_180_days' : 'weight_at_least_200_kg';
  } else {
    stage = 'unclassified';
    reason = 'insufficient_stage_data';
  }
  return { stage, classification, confirmed: false, reason };
}

function unavailable(
  reason: string,
  assignedExpenses: number,
  stage: CommercialStage = 'unclassified',
  classification: MarketClassification = null,
): AnimalMarketValue {
  return {
    status: 'unavailable',
    reason,
    stage,
    classification,
    profileConfirmed: false,
    yieldPercent: null,
    lowerYieldPercent: null,
    upperYieldPercent: null,
    yieldSource: null,
    estimatedCarcassWeightKg: null,
    quotePrice: null,
    marketDate: null,
    marketStale: false,
    centralValue: null,
    lowerValue: null,
    upperValue: null,
    assignedExpenses,
    potentialMargin: null,
    confidence: 'unavailable',
    reasons: [reason],
  };
}

function isStale(date: string, now: Date) {
  const parsed = parseDate(date);
  return !parsed || (now.getTime() - parsed.getTime()) / DAY_MS > 10;
}

function getConfidence(input: {
  confirmed: boolean;
  stage: CommercialStage;
  weightAgeDays: number | null;
  yieldSource: 'animal' | 'breed' | 'farm' | null;
  stale: boolean;
}) : MarketConfidence {
  if (!input.confirmed || input.stale || (input.weightAgeDays != null && input.weightAgeDays > 90)) return 'low';
  if (input.stage !== 'carcass') return 'high';
  if (input.weightAgeDays != null && input.weightAgeDays <= 30 && input.yieldSource !== 'farm') return 'high';
  return 'medium';
}

export function calculateAnimalMarketValue(input: {
  animal: { id: string; status: string; sex: string; breed: string | null; birthDate: string | null };
  latestWeight: { weightKg: number; weightDate: string } | null;
  profile: { stage: CommercialStage; classification: MarketClassification; yieldPercent: number | null; confirmed: boolean } | null;
  settings: { defaultYieldPercent: number; rubiaGallegaYieldPercent: number };
  quotes: ValuationQuote[];
  assignedExpenses: number;
  now: Date;
}): AnimalMarketValue {
  if (input.animal.status !== 'active') return unavailable('animal_not_active', input.assignedExpenses);
  if (input.animal.sex !== 'male' && input.animal.sex !== 'female') return unavailable('sex_required', input.assignedExpenses);

  const suggestion = suggestCommercialStage({
    birthDate: input.animal.birthDate,
    latestWeightKg: input.latestWeight?.weightKg ?? null,
    now: input.now,
  });
  const confirmed = input.profile?.confirmed === true;
  const stage = confirmed ? input.profile!.stage : suggestion.stage;
  const classification = confirmed ? input.profile!.classification : suggestion.classification;
  if (stage === 'unclassified') return unavailable('category_required', input.assignedExpenses, stage, classification);

  const expectedType = stage === 'carcass' ? 'carcass' : 'rearing';
  const expectedClassification: MarketClassification = stage === 'rearing_lactating'
    ? 'lactating'
    : stage === 'rearing_weaned'
      ? 'weaned'
      : classification ?? 'R';
  const compatibleQuotes = input.quotes.filter((quote) =>
    quote.marketType === expectedType &&
    quote.sex === input.animal.sex &&
    (expectedType === 'carcass' || quote.classification === expectedClassification),
  );
  const selected = compatibleQuotes.find((quote) => quote.classification === expectedClassification);
  if (!selected) return unavailable('quote_required', input.assignedExpenses, stage, expectedClassification);
  const stale = isStale(selected.marketDate, input.now);
  const reasons: string[] = [];
  if (!confirmed) reasons.push('category_unconfirmed');
  if (stale) reasons.push('market_older_than_10_days');

  if (stage !== 'carcass') {
    const value = round(selected.price);
    return {
      status: 'valued', reason: null, stage, classification: expectedClassification,
      profileConfirmed: confirmed, yieldPercent: null, lowerYieldPercent: null,
      upperYieldPercent: null, yieldSource: null, estimatedCarcassWeightKg: null,
      quotePrice: selected.price, marketDate: selected.marketDate, marketStale: stale,
      centralValue: value, lowerValue: value, upperValue: value,
      assignedExpenses: round(input.assignedExpenses), potentialMargin: round(value - input.assignedExpenses),
      confidence: getConfidence({ confirmed, stage, weightAgeDays: null, yieldSource: null, stale }), reasons,
    };
  }

  if (!input.latestWeight || !Number.isFinite(input.latestWeight.weightKg) || input.latestWeight.weightKg <= 0) {
    return unavailable('weight_required', input.assignedExpenses, stage, expectedClassification);
  }
  let yieldPercent: number;
  let yieldSource: 'animal' | 'breed' | 'farm';
  if (confirmed && input.profile?.yieldPercent != null) {
    yieldPercent = clampYield(input.profile.yieldPercent);
    yieldSource = 'animal';
  } else if (normalizeBreed(input.animal.breed).includes('rubia-gallega')) {
    yieldPercent = clampYield(input.settings.rubiaGallegaYieldPercent);
    yieldSource = 'breed';
  } else {
    yieldPercent = clampYield(input.settings.defaultYieldPercent);
    yieldSource = 'farm';
  }
  const lowerYieldPercent = clampYield(yieldPercent - 3);
  const upperYieldPercent = clampYield(yieldPercent + 3);
  const carcassPrices = compatibleQuotes.map((quote) => quote.price).filter((price) => Number.isFinite(price) && price > 0);
  const lowerPrice = Math.min(...carcassPrices);
  const upperPrice = Math.max(...carcassPrices);
  const estimatedCarcassWeightKg = round(input.latestWeight.weightKg * yieldPercent / 100, 2);
  const centralValue = round(estimatedCarcassWeightKg * selected.price);
  const lowerValue = round(input.latestWeight.weightKg * lowerYieldPercent / 100 * lowerPrice);
  const upperValue = round(input.latestWeight.weightKg * upperYieldPercent / 100 * upperPrice);
  const weightAgeDays = ageInDays(input.latestWeight.weightDate, input.now);
  if (weightAgeDays != null && weightAgeDays > 90) reasons.push('weight_older_than_90_days');

  return {
    status: 'valued', reason: null, stage, classification: expectedClassification,
    profileConfirmed: confirmed, yieldPercent, lowerYieldPercent, upperYieldPercent, yieldSource,
    estimatedCarcassWeightKg, quotePrice: selected.price, marketDate: selected.marketDate,
    marketStale: stale, centralValue, lowerValue, upperValue,
    assignedExpenses: round(input.assignedExpenses), potentialMargin: round(centralValue - input.assignedExpenses),
    confidence: getConfidence({ confirmed, stage, weightAgeDays, yieldSource, stale }), reasons,
  };
}

export function aggregateFarmMarketValue(values: Array<Pick<AnimalMarketValue, 'status' | 'centralValue' | 'lowerValue' | 'upperValue' | 'confidence' | 'potentialMargin'>>) {
  const valued = values.filter((value) => value.status === 'valued' && value.centralValue != null);
  return {
    centralValue: round(valued.reduce((sum, value) => sum + (value.centralValue ?? 0), 0)),
    lowerValue: round(valued.reduce((sum, value) => sum + (value.lowerValue ?? 0), 0)),
    upperValue: round(valued.reduce((sum, value) => sum + (value.upperValue ?? 0), 0)),
    potentialMargin: round(valued.reduce((sum, value) => sum + (value.potentialMargin ?? 0), 0)),
    valuedAnimals: valued.length,
    pendingAnimals: values.length - valued.length,
    lowConfidenceValue: round(valued.filter((value) => value.confidence === 'low').reduce((sum, value) => sum + (value.centralValue ?? 0), 0)),
  };
}

export function calculateFeedMarketValue(input: {
  stockKg: number;
  quotePricePerTonne: number;
  quoteMarketDate: string;
  lastPurchase: { totalAmount: number; quantityKg: number } | null;
  now: Date;
}) {
  const marketPricePerKg = round(input.quotePricePerTonne / 1000, 6);
  const stockValue = round(Math.max(0, input.stockKg) * marketPricePerKg);
  const validPurchase = input.lastPurchase && input.lastPurchase.totalAmount > 0 && input.lastPurchase.quantityKg > 0
    ? input.lastPurchase
    : null;
  const purchasePricePerKg = validPurchase ? round(validPurchase.totalAmount / validPurchase.quantityKg, 6) : null;
  return {
    marketPricePerKg,
    stockValue,
    purchasePricePerKg,
    differencePerTonne: purchasePricePerKg == null ? null : round(purchasePricePerKg * 1000 - input.quotePricePerTonne),
    marketStale: isStale(input.quoteMarketDate, input.now),
  };
}
