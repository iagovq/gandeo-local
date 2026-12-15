import type { DairyForecastInput, DairyForecastResult, ForecastInput, ForecastResult } from './forecast.types.ts';

function rate(value: number, name: string) {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error(`forecast_invalid_rate:${name}`);
}

export function calculateForecast(input: ForecastInput): ForecastResult {
  rate(input.assumptions.calvingRate, 'calvingRate');
  rate(input.assumptions.calfMortalityRate, 'calfMortalityRate');
  rate(input.assumptions.saleRate, 'saleRate');
  let cash = input.opening.cashCents;
  let calves = input.opening.calves;
  let pendingReceipts = 0;
  let pendingPayments = 0;
  const months = [];
  for (let month = 1; month <= 12; month += 1) {
    const openingCashCents = cash;
    const births = month <= 6
      ? Math.round((input.opening.pregnantCows * input.assumptions.calvingRate) / 6)
      : 0;
    const deaths = Math.round((calves + births) * input.assumptions.calfMortalityRate / 12);
    const saleEligible = month >= 7 ? calves + births - deaths : 0;
    const calvesSold = Math.max(0, Math.round((saleEligible * input.assumptions.saleRate) / 6));
    const revenueCents = Math.round(calvesSold * input.assumptions.averageSaleWeightKg * input.assumptions.salePriceCentsPerKg);
    const headCount = input.opening.breedingCows + calves + births - deaths;
    const variableCostsCents = Math.round(
      input.opening.breedingCows * input.assumptions.feedCostCentsPerCowMonth +
      headCount * input.assumptions.veterinaryCostCentsPerHeadYear / 12,
    );
    const fixedCostsCents = Math.round(
      input.assumptions.monthlyFixedCostsCents * (1 + input.assumptions.fixedCostInflation),
    );
    const inflowsCents = input.assumptions.collectionDelayDays > 30 ? pendingReceipts : revenueCents;
    pendingReceipts = input.assumptions.collectionDelayDays > 30 ? revenueCents : 0;
    const costs = variableCostsCents + fixedCostsCents;
    const outflowsCents = input.assumptions.paymentDelayDays > 30 ? pendingPayments : costs;
    pendingPayments = input.assumptions.paymentDelayDays > 30 ? costs : 0;
    const profitCents = revenueCents - costs;
    cash += inflowsCents - outflowsCents;
    calves = Math.max(0, calves + births - deaths - calvesSold);
    months.push({
      month,
      openingCashCents,
      births,
      deaths,
      calvesSold,
      closingCalves: calves,
      revenueCents,
      variableCostsCents,
      fixedCostsCents,
      inflowsCents,
      outflowsCents,
      profitCents,
      closingCashCents: cash,
    });
  }
  const totalRevenueCents = months.reduce((sum, month) => sum + month.revenueCents, 0);
  const totalCostsCents = months.reduce((sum, month) => sum + month.variableCostsCents + month.fixedCostsCents, 0);
  const equityCents = cash;
  return {
    fiscalYear: input.fiscalYear,
    scenario: input.scenario,
    months,
    totalRevenueCents,
    totalCostsCents,
    profitCents: totalRevenueCents - totalCostsCents,
    closingCashCents: cash,
    projectedBalance: { assetsCents: cash, liabilitiesCents: 0, equityCents, balanced: true },
    warnings: cash < 0 ? ['projected_negative_cash'] : [],
    engineVersion: '1.0.0',
  };
}

export function calculateDairyForecast(input: DairyForecastInput): DairyForecastResult {
  for (const [name, value] of [
    ['monthlyProductionChangeRate', input.assumptions.monthlyProductionChangeRate],
    ['milkPriceChangeRate', input.assumptions.milkPriceChangeRate],
  ] as const) {
    if (!Number.isFinite(value) || value < -0.5 || value > 0.5) throw new Error(`forecast_invalid_change:${name}`);
  }
  const nonNegative = [
    input.openingCashCents,
    input.assumptions.monthlyLiters,
    input.assumptions.priceCentsPerLiter,
    input.assumptions.feedCostCentsPerLiter,
    input.assumptions.otherVariableCostCentsPerLiter,
    input.assumptions.monthlyFixedCostsCents,
  ];
  if (nonNegative.some((value) => !Number.isFinite(value) || value < 0)) throw new Error('dairy_forecast_invalid_assumption');
  let cash = Math.round(input.openingCashCents);
  const months = Array.from({ length: 12 }, (_, index) => {
    const productionFactor = (1 + input.assumptions.monthlyProductionChangeRate) ** index;
    const priceFactor = (1 + input.assumptions.milkPriceChangeRate) ** index;
    const liters = Math.round(input.assumptions.monthlyLiters * productionFactor);
    const priceCentsPerLiter = Math.round(input.assumptions.priceCentsPerLiter * priceFactor * 100) / 100;
    const revenueCents = Math.round(liters * priceCentsPerLiter);
    const variableCostsCents = Math.round(liters * (input.assumptions.feedCostCentsPerLiter + input.assumptions.otherVariableCostCentsPerLiter));
    const fixedCostsCents = Math.round(input.assumptions.monthlyFixedCostsCents);
    const profitCents = revenueCents - variableCostsCents - fixedCostsCents;
    cash += profitCents;
    return { month: index + 1, liters, priceCentsPerLiter, revenueCents, variableCostsCents, fixedCostsCents, profitCents, closingCashCents: cash };
  });
  const totalRevenueCents = months.reduce((total, month) => total + month.revenueCents, 0);
  const totalCostsCents = months.reduce((total, month) => total + month.variableCostsCents + month.fixedCostsCents, 0);
  return {
    fiscalYear: input.fiscalYear,
    scenario: input.scenario,
    months,
    totalRevenueCents,
    totalCostsCents,
    profitCents: totalRevenueCents - totalCostsCents,
    closingCashCents: cash,
    warnings: cash < 0 ? ['projected_negative_cash'] : [],
    engineVersion: 'dairy-1.0.0',
  };
}
