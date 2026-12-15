export type ForecastScenario = 'conservative' | 'base' | 'favorable';

export type ForecastAssumptions = {
  calvingRate: number;
  calfMortalityRate: number;
  saleRate: number;
  averageSaleWeightKg: number;
  salePriceCentsPerKg: number;
  feedCostCentsPerCowMonth: number;
  veterinaryCostCentsPerHeadYear: number;
  monthlyFixedCostsCents: number;
  fixedCostInflation: number;
  collectionDelayDays: number;
  paymentDelayDays: number;
};

export type ForecastInput = {
  fiscalYear: number;
  scenario: ForecastScenario;
  opening: {
    cashCents: number;
    breedingCows: number;
    pregnantCows: number;
    calves: number;
  };
  assumptions: ForecastAssumptions;
};

export type ForecastMonth = {
  month: number;
  openingCashCents: number;
  births: number;
  deaths: number;
  calvesSold: number;
  closingCalves: number;
  revenueCents: number;
  variableCostsCents: number;
  fixedCostsCents: number;
  inflowsCents: number;
  outflowsCents: number;
  profitCents: number;
  closingCashCents: number;
};

export type ForecastResult = {
  fiscalYear: number;
  scenario: ForecastScenario;
  months: ForecastMonth[];
  totalRevenueCents: number;
  totalCostsCents: number;
  profitCents: number;
  closingCashCents: number;
  projectedBalance: {
    assetsCents: number;
    liabilitiesCents: number;
    equityCents: number;
    balanced: true;
  };
  warnings: string[];
  engineVersion: '1.0.0';
};

export type DairyForecastInput = {
  fiscalYear: number;
  scenario: ForecastScenario;
  openingCashCents: number;
  assumptions: {
    monthlyLiters: number;
    priceCentsPerLiter: number;
    feedCostCentsPerLiter: number;
    otherVariableCostCentsPerLiter: number;
    monthlyFixedCostsCents: number;
    monthlyProductionChangeRate: number;
    milkPriceChangeRate: number;
  };
};

export type DairyForecastResult = {
  fiscalYear: number;
  scenario: ForecastScenario;
  months: Array<{
    month: number;
    liters: number;
    priceCentsPerLiter: number;
    revenueCents: number;
    variableCostsCents: number;
    fixedCostsCents: number;
    profitCents: number;
    closingCashCents: number;
  }>;
  totalRevenueCents: number;
  totalCostsCents: number;
  profitCents: number;
  closingCashCents: number;
  warnings: string[];
  engineVersion: 'dairy-1.0.0';
};
