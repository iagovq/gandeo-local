export type MarketType = 'carcass' | 'rearing' | 'feed';
export type MarketSex = 'male' | 'female' | null;
export type MarketClassification = 'R' | 'U' | 'lactating' | 'weaned' | 'average' | null;
export type MarketUnit = 'eur_per_carcass_kg' | 'eur_per_head' | 'eur_per_tonne';

export type MarketQuoteInput = {
  sourceKey: 'dixitega';
  marketType: MarketType;
  marketName: string;
  productKey: string;
  productLabel: string;
  sex: MarketSex;
  classification: MarketClassification;
  price: number;
  unit: MarketUnit;
  marketDate: string;
  capturedAt: string;
  previousPrice: number | null;
  variation: number | null;
  sourceUrl: string;
  canonical: boolean;
  rawPayload: Record<string, unknown>;
};
