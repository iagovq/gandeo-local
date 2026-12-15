import type { MarketClassification, MarketType, MarketUnit } from '../market-data/market-data.types';

export type CommercialStage = 'rearing_lactating' | 'rearing_weaned' | 'carcass' | 'unclassified';
export type MarketConfidence = 'high' | 'medium' | 'low' | 'unavailable';

export type ValuationQuote = {
  marketType: MarketType;
  sex: 'male' | 'female' | null;
  classification: MarketClassification;
  price: number;
  marketDate: string;
  unit: MarketUnit;
};

export type FarmMarketAnimal = {
  id: string;
  earTag: string;
  name: string | null;
  sex: string;
  breed: string | null;
  latestWeightKg: number | null;
  latestWeightDate: string | null;
  market: AnimalMarketValue;
};

export type FarmMarketValuation = {
  farmId: string;
  sourceName: 'Dixitega';
  sourceUrl: 'https://dixitega.com/es/';
  marketDate: string | null;
  summary: ReturnType<typeof import('./market-valuation.rules').aggregateFarmMarketValue>;
  animals: FarmMarketAnimal[];
  feed: Array<{
    id: string;
    name: string;
    stockKg: number;
    mappedProductKey: string | null;
    market: null | ReturnType<typeof import('./market-valuation.rules').calculateFeedMarketValue> & {
      quotePricePerTonne: number;
      marketDate: string;
      productLabel: string;
    };
  }>;
  feedMarketOptions: Array<{ productKey: string; productLabel: string; price: number; marketDate: string }>;
  history: Array<{
    key: string;
    label: string;
    unit: MarketUnit;
    points: Array<{ date: string; price: number }>;
  }>;
  settings: { defaultYieldPercent: number; rubiaGallegaYieldPercent: number; defaultClassification: 'R' | 'U' };
};

export type AnimalMarketValue = {
  status: 'valued' | 'unavailable';
  reason: string | null;
  stage: CommercialStage;
  classification: MarketClassification;
  profileConfirmed: boolean;
  yieldPercent: number | null;
  lowerYieldPercent: number | null;
  upperYieldPercent: number | null;
  yieldSource: 'animal' | 'breed' | 'farm' | null;
  estimatedCarcassWeightKg: number | null;
  quotePrice: number | null;
  marketDate: string | null;
  marketStale: boolean;
  centralValue: number | null;
  lowerValue: number | null;
  upperValue: number | null;
  assignedExpenses: number;
  potentialMargin: number | null;
  confidence: MarketConfidence;
  reasons: string[];
};
