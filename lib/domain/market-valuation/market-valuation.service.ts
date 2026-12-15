import { calculateAnimalMarketValue, aggregateFarmMarketValue, calculateFeedMarketValue } from './market-valuation.rules.ts';
import type { CommercialStage, FarmMarketValuation, ValuationQuote } from './market-valuation.types.ts';
import type { MarketClassification, MarketType, MarketUnit } from '../market-data/market-data.types';

type AnimalInput = { id: string; earTag: string; name: string | null; sex: string; breed: string | null; birthDate: string | null; status: string };
type WeightInput = { animalId: string; weightKg: number; weightDate: string };
type ProfileInput = { animalId: string; stage: CommercialStage; classification: MarketClassification; yieldPercent: number | null; confirmed: boolean };
type QuoteInput = ValuationQuote & { productKey: string; productLabel: string; marketName: string; canonical: boolean };
type FeedProductInput = { id: string; name: string };
type FeedMovementInput = { productId: string; type: 'in' | 'out' | 'adjustment'; quantityKg: number };
type FeedMappingInput = { feedProductId: string; marketProductKey: string };

export type FarmMarketValuationInput = {
  farmId: string;
  now: Date;
  animals: AnimalInput[];
  weights: WeightInput[];
  profiles: ProfileInput[];
  settings: { defaultYieldPercent: number; rubiaGallegaYieldPercent: number; defaultClassification: 'R' | 'U' };
  quotes: QuoteInput[];
  animalExpenses: Map<string, number>;
  feedProducts: FeedProductInput[];
  feedMovements: FeedMovementInput[];
  feedMappings: FeedMappingInput[];
};

function latestCanonicalQuotes(quotes: QuoteInput[]) {
  const latest = new Map<string, QuoteInput>();
  for (const quote of quotes.filter((item) => item.canonical).sort((a, b) => b.marketDate.localeCompare(a.marketDate))) {
    const key = [quote.marketType, quote.productKey, quote.sex, quote.classification].join('|');
    if (!latest.has(key)) latest.set(key, quote);
  }
  return [...latest.values()];
}

export function buildFarmMarketValuation(input: FarmMarketValuationInput): FarmMarketValuation {
  const canonical = latestCanonicalQuotes(input.quotes);
  const latestWeights = new Map<string, WeightInput>();
  for (const weight of [...input.weights].sort((a, b) => b.weightDate.localeCompare(a.weightDate))) {
    if (!latestWeights.has(weight.animalId)) latestWeights.set(weight.animalId, weight);
  }
  const profiles = new Map(input.profiles.map((profile) => [profile.animalId, profile]));
  const valuationQuotes: ValuationQuote[] = canonical.map(({ marketType, sex, classification, price, marketDate, unit }) => ({ marketType, sex, classification, price, marketDate, unit }));
  const animals = input.animals.map((animal) => {
    const latestWeight = latestWeights.get(animal.id) ?? null;
    return {
      id: animal.id,
      earTag: animal.earTag,
      name: animal.name,
      sex: animal.sex,
      breed: animal.breed,
      latestWeightKg: latestWeight?.weightKg ?? null,
      latestWeightDate: latestWeight?.weightDate ?? null,
      market: calculateAnimalMarketValue({
        animal: { id: animal.id, status: animal.status, sex: animal.sex, breed: animal.breed, birthDate: animal.birthDate },
        latestWeight: latestWeight ? { weightKg: latestWeight.weightKg, weightDate: latestWeight.weightDate } : null,
        profile: profiles.get(animal.id) ?? null,
        settings: input.settings,
        quotes: valuationQuotes,
        assignedExpenses: input.animalExpenses.get(animal.id) ?? 0,
        now: input.now,
      }),
    };
  });
  const stock = new Map<string, number>();
  for (const movement of input.feedMovements) {
    const sign = movement.type === 'out' ? -1 : 1;
    stock.set(movement.productId, (stock.get(movement.productId) ?? 0) + sign * movement.quantityKg);
  }
  const mappings = new Map(input.feedMappings.map((mapping) => [mapping.feedProductId, mapping.marketProductKey]));
  const feedQuotes = canonical.filter((quote) => quote.marketType === 'feed');
  const feed = input.feedProducts.map((product) => {
    const mappedProductKey = mappings.get(product.id) ?? null;
    const quote = mappedProductKey ? feedQuotes.find((item) => item.productKey === mappedProductKey) : null;
    const stockKg = Math.max(0, stock.get(product.id) ?? 0);
    return {
      id: product.id,
      name: product.name,
      stockKg,
      mappedProductKey,
      market: quote ? {
        ...calculateFeedMarketValue({ stockKg, quotePricePerTonne: quote.price, quoteMarketDate: quote.marketDate, lastPurchase: null, now: input.now }),
        quotePricePerTonne: quote.price,
        marketDate: quote.marketDate,
        productLabel: quote.productLabel,
      } : null,
    };
  });
  const marketDate = canonical.map((quote) => quote.marketDate).sort().at(-1) ?? null;
  const historyBuckets = new Map<string, { label: string; unit: MarketUnit; dates: Map<string, number[]> }>();
  for (const quote of input.quotes) {
    const key = [quote.marketType, quote.productKey, quote.sex, quote.classification].join('|');
    const bucket = historyBuckets.get(key) ?? { label: quote.productLabel, unit: quote.unit, dates: new Map<string, number[]>() };
    const values = bucket.dates.get(quote.marketDate) ?? [];
    values.push(quote.price);
    bucket.dates.set(quote.marketDate, values);
    historyBuckets.set(key, bucket);
  }
  const history = [...historyBuckets.entries()].map(([key, bucket]) => ({
    key,
    label: bucket.label,
    unit: bucket.unit,
    points: [...bucket.dates.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-12).map(([date, values]) => ({ date, price: Math.round(values.reduce((sum, value) => sum + value, 0) / values.length * 100) / 100 })),
  })).filter((series) => series.points.length > 0).sort((a, b) => b.points.length - a.points.length);
  return {
    farmId: input.farmId,
    sourceName: 'Dixitega',
    sourceUrl: 'https://dixitega.com/es/',
    marketDate,
    summary: aggregateFarmMarketValue(animals.map((animal) => animal.market)),
    animals,
    feed,
    feedMarketOptions: feedQuotes.map((quote) => ({ productKey: quote.productKey, productLabel: quote.productLabel, price: quote.price, marketDate: quote.marketDate })),
    history,
    settings: input.settings,
  };
}

type DbQuote = { market_type: MarketType; product_key: string; product_label: string; sex: 'male' | 'female' | null; classification: MarketClassification; price: number | string; unit: MarketUnit; market_date: string; market_name: string; canonical: boolean };

export async function getFarmMarketValuation(farmId: string, now = new Date()): Promise<FarmMarketValuation> {
  const [
    { createClient },
    { getAnimalProfitability },
    { getAnimalsForFarm },
    { getWeightRecordsForFarm },
    { getFeedProductsForFarm, getFeedMovementsForFarm },
  ] = await Promise.all([
    import('../../supabase/server.ts'),
    import('../reports/animal-profit.service.ts'),
    import('../animals/animal.service.ts'),
    import('../weight/weight.service.ts'),
    import('../feed/feed.service.ts'),
  ]);
  const supabase = await createClient();
  const [allAnimals, weightRecords, profiles, settings, quotes, feedProducts, feedMovements, mappings, profits] = await Promise.all([
    getAnimalsForFarm(farmId),
    getWeightRecordsForFarm(farmId),
    supabase.from('animal_market_profiles').select('animal_id,commercial_stage,carcass_classification,carcass_yield_percent,confirmed_by_user').eq('farm_id', farmId),
    supabase.from('farm_market_settings').select('default_carcass_yield_percent,rubia_gallega_yield_percent,default_carcass_classification').eq('farm_id', farmId).maybeSingle(),
    supabase.from('market_quotes').select('market_type,product_key,product_label,sex,classification,price,unit,market_date,market_name,canonical').gte('market_date', new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)).order('market_date', { ascending: false }),
    getFeedProductsForFarm(farmId),
    getFeedMovementsForFarm(farmId),
    supabase.from('feed_market_mappings').select('feed_product_id,market_product_key').eq('farm_id', farmId),
    getAnimalProfitability(farmId),
  ]);
  for (const result of [profiles, settings, quotes, mappings]) {
    if (result.error) throw new Error(result.error.message);
  }
  const settingRow = settings.data as null | { default_carcass_yield_percent: number | string; rubia_gallega_yield_percent: number | string; default_carcass_classification: 'R' | 'U' };
  const activeAnimals = allAnimals.filter((animal) => animal.status === 'active');
  return buildFarmMarketValuation({
    farmId, now,
    animals: activeAnimals.map((row) => ({ id: row.id, earTag: row.earTag ?? '', name: row.name, sex: row.sex, breed: row.breed, birthDate: row.birthDate, status: row.status })),
    weights: weightRecords.map((row) => ({ animalId: row.animalId, weightKg: Number(row.weightKg), weightDate: row.weightDate })),
    profiles: (profiles.data ?? []).map((row) => ({ animalId: row.animal_id, stage: row.commercial_stage as CommercialStage, classification: row.carcass_classification as MarketClassification, yieldPercent: row.carcass_yield_percent == null ? null : Number(row.carcass_yield_percent), confirmed: row.confirmed_by_user })),
    settings: { defaultYieldPercent: Number(settingRow?.default_carcass_yield_percent ?? 55), rubiaGallegaYieldPercent: Number(settingRow?.rubia_gallega_yield_percent ?? 60), defaultClassification: settingRow?.default_carcass_classification ?? 'R' },
    quotes: ((quotes.data ?? []) as DbQuote[]).map((row) => ({ marketType: row.market_type, productKey: row.product_key, productLabel: row.product_label, sex: row.sex, classification: row.classification, price: Number(row.price), unit: row.unit, marketDate: row.market_date, marketName: row.market_name, canonical: row.canonical })),
    animalExpenses: new Map(profits.map((animal) => [animal.animalId, animal.totalExpense])),
    feedProducts: [...feedProducts].sort((a, b) => a.name.localeCompare(b.name)).map((row) => ({ id: row.id, name: row.name })),
    feedMovements: feedMovements.map((row) => ({ productId: row.productId, type: row.type as FeedMovementInput['type'], quantityKg: Number(row.quantityKg) })),
    feedMappings: (mappings.data ?? []).map((row) => ({ feedProductId: row.feed_product_id, marketProductKey: row.market_product_key })),
  });
}
