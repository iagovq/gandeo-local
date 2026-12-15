'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';

import { calculateForecast } from '@/lib/domain/forecast/forecast-engine';
import type {
  ForecastAssumptions,
  ForecastScenario,
} from '@/lib/domain/forecast/forecast.types';

type Props = {
  locale: 'es' | 'gl';
  farmId: string;
  opening: {
    breedingCows: number;
    pregnantCows: number;
    calves: number;
    cashCents: number;
  };
  warnings: string[];
};

const scenarioAdjustments: Record<
  ForecastScenario,
  { price: number; calving: number; mortality: number; costs: number }
> = {
  conservative: { price: 0.9, calving: 0.95, mortality: 1.1, costs: 1.1 },
  base: { price: 1, calving: 1, mortality: 1, costs: 1 },
  favorable: { price: 1.1, calving: 1.03, mortality: 0.9, costs: 0.95 },
};

const euros = (cents: number, locale: string) =>
  new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(cents / 100);

export function ForecastWorkspace({ locale, farmId, opening, warnings }: Props) {
  const gl = locale === 'gl';
  const [inputs, setInputs] = useState({
    ...opening,
    calvingRate: 92,
    mortalityRate: 3,
    saleRate: 85,
    saleWeightKg: 280,
    salePriceEurosKg: 5.2,
    feedEurosCowMonth: 85,
    veterinaryEurosHeadYear: 72,
    fixedCostsEurosMonth: 2500,
  });
  const [confirmed, setConfirmed] = useState(false);
  const fiscalYear = new Date().getFullYear() + 1;

  const results = useMemo(() => {
    const base: ForecastAssumptions = {
      calvingRate: inputs.calvingRate / 100,
      calfMortalityRate: inputs.mortalityRate / 100,
      saleRate: inputs.saleRate / 100,
      averageSaleWeightKg: inputs.saleWeightKg,
      salePriceCentsPerKg: Math.round(inputs.salePriceEurosKg * 100),
      feedCostCentsPerCowMonth: Math.round(inputs.feedEurosCowMonth * 100),
      veterinaryCostCentsPerHeadYear: Math.round(
        inputs.veterinaryEurosHeadYear * 100,
      ),
      monthlyFixedCostsCents: Math.round(inputs.fixedCostsEurosMonth * 100),
      fixedCostInflation: 0.03,
      collectionDelayDays: 15,
      paymentDelayDays: 30,
    };
    return (Object.keys(scenarioAdjustments) as ForecastScenario[]).map(
      (scenario) => {
        const adjustment = scenarioAdjustments[scenario];
        return calculateForecast({
          fiscalYear,
          scenario,
          opening: {
            cashCents: Math.round(inputs.cashCents),
            breedingCows: Math.round(inputs.breedingCows),
            pregnantCows: Math.round(inputs.pregnantCows),
            calves: Math.round(inputs.calves),
          },
          assumptions: {
            ...base,
            calvingRate: Math.min(1, base.calvingRate * adjustment.calving),
            calfMortalityRate: Math.min(
              1,
              base.calfMortalityRate * adjustment.mortality,
            ),
            salePriceCentsPerKg: Math.round(
              base.salePriceCentsPerKg * adjustment.price,
            ),
            feedCostCentsPerCowMonth: Math.round(
              base.feedCostCentsPerCowMonth * adjustment.costs,
            ),
            monthlyFixedCostsCents: Math.round(
              base.monthlyFixedCostsCents * adjustment.costs,
            ),
          },
        });
      },
    );
  }, [fiscalYear, inputs]);

  const numberField = (
    key: keyof typeof inputs,
    label: string,
    step = '1',
  ) => (
    <label className="grid gap-2 text-sm font-semibold text-foreground">
      {label}
      <input
        type="number"
        min="0"
        step={step}
        value={inputs[key]}
        onChange={(event) => {
          setConfirmed(false);
          setInputs((current) => ({
            ...current,
            [key]: Number(event.target.value),
          }));
        }}
        className="h-11 rounded-xl border border-border bg-background px-3 font-normal shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />
    </label>
  );

  return (
    <div className="space-y-8">
      <section className="overflow-hidden rounded-[2rem] border border-primary/25 bg-gradient-to-br from-primary/20 via-card to-accent/15 p-6 text-foreground shadow-xl md:p-9">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary">
            {gl ? 'Planificación · estimación' : 'Planificación · estimación'}
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight md:text-5xl">
            {gl
              ? `Previsión económica ${fiscalYear}`
              : `Previsión económica ${fiscalYear}`}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
            {gl
              ? 'Parte dos animais e preñeces rexistrados. Revisa os supostos e compara tres futuros posibles antes de decidir.'
              : 'Parte de los animales y gestaciones registrados. Revisa los supuestos y compara tres futuros posibles antes de decidir.'}
          </p>
        </div>
        <div className="mt-7 flex flex-wrap gap-3 text-xs font-semibold">
          <span className="rounded-full border border-border/60 bg-card/70 px-4 py-2">
            {gl ? 'Datos reais: inventario actual' : 'Datos reales: inventario actual'}
          </span>
          <span className="rounded-full border border-white/20 px-4 py-2">
            {gl ? 'Resultados: estimación' : 'Resultados: estimación'}
          </span>
          <span className="rounded-full border border-white/20 px-4 py-2">
            {gl ? `Explotación ${farmId.slice(0, 8)}` : `Explotación ${farmId.slice(0, 8)}`}
          </span>
        </div>
      </section>

      {warnings.length ? (
        <div role="status" className="rounded-2xl border border-warning/30 bg-warning-muted p-4 text-sm text-warning">
          {gl
            ? 'Hai datos incompletos. A previsión segue dispoñible, pero convén revisar datas de parto, idade ou categoría dos animais.'
            : 'Hay datos incompletos. La previsión sigue disponible, pero conviene revisar fechas de parto, edad o categoría de los animales.'}
        </div>
      ) : null}

      <section aria-labelledby="starting-data" className="rounded-[1.75rem] border border-border bg-card p-5 shadow-sm md:p-7">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-primary">01 · {gl ? 'Punto de partida' : 'Punto de partida'}</p>
            <h2 id="starting-data" className="mt-2 text-2xl font-bold">
              {gl ? 'Datos confirmados e supostos' : 'Datos confirmados y supuestos'}
            </h2>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${confirmed ? 'bg-success-muted text-primary' : 'bg-warning-muted text-warning'}`}>
            {confirmed ? (gl ? 'Revisados' : 'Revisados') : (gl ? 'Pendentes de confirmar' : 'Pendientes de confirmar')}
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {numberField('breedingCows', gl ? 'Vacas reprodutoras' : 'Vacas reproductoras')}
          {numberField('pregnantCows', gl ? 'Vacas preñadas' : 'Vacas preñadas')}
          {numberField('calves', gl ? 'Terneiros actuais' : 'Terneros actuales')}
          {numberField('cashCents', gl ? 'Tesourería inicial (céntimos)' : 'Tesorería inicial (céntimos)')}
          {numberField('calvingRate', gl ? 'Taxa de partos (%)' : 'Tasa de partos (%)', '0.1')}
          {numberField('mortalityRate', gl ? 'Mortalidade de crías (%)' : 'Mortalidad de crías (%)', '0.1')}
          {numberField('saleRate', gl ? 'Taxa de venda (%)' : 'Tasa de venta (%)', '0.1')}
          {numberField('saleWeightKg', gl ? 'Peso medio de venda (kg)' : 'Peso medio de venta (kg)', '1')}
          {numberField('salePriceEurosKg', gl ? 'Prezo de venda (€/kg)' : 'Precio de venta (€/kg)', '0.01')}
          {numberField('feedEurosCowMonth', gl ? 'Penso por vaca/mes (€)' : 'Alimentación por vaca/mes (€)', '0.01')}
          {numberField('veterinaryEurosHeadYear', gl ? 'Veterinario por cabeza/ano (€)' : 'Veterinario por cabeza/año (€)', '0.01')}
          {numberField('fixedCostsEurosMonth', gl ? 'Custos fixos/mes (€)' : 'Costes fijos/mes (€)', '1')}
        </div>
        <button
          type="button"
          onClick={() => setConfirmed(true)}
          className="mt-6 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-sm transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {gl ? 'Confirmar supostos para esta simulación' : 'Confirmar supuestos para esta simulación'}
        </button>
      </section>

      <section aria-labelledby="scenarios-title">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">02 · {gl ? 'Escenarios' : 'Escenarios'}</p>
        <h2 id="scenarios-title" className="mt-2 text-2xl font-bold">
          {gl ? 'Tres lecturas do próximo ano' : 'Tres lecturas del próximo año'}
        </h2>
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          {results.map((result) => {
            const name = result.scenario === 'conservative'
              ? 'Conservador'
              : result.scenario === 'base'
                ? 'Base'
                : 'Favorable';
            return (
              <article key={result.scenario} className={`rounded-[1.6rem] border p-5 ${result.scenario === 'base' ? 'border-primary/40 bg-primary/5 shadow-md' : 'border-border bg-card'}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold">{name}</h3>
                  <span className="text-xs font-semibold text-muted-foreground">{gl ? 'Estimación' : 'Estimación'}</span>
                </div>
                <dl className="mt-6 grid gap-4">
                  <div><dt className="text-xs text-muted-foreground">{gl ? 'Facturación prevista' : 'Facturación prevista'}</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{euros(result.totalRevenueCents, locale)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">{gl ? 'Gastos previstos' : 'Gastos previstos'}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{euros(result.totalCostsCents, locale)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">{gl ? 'Caixa ao peche' : 'Caja al cierre'}</dt><dd className={`mt-1 text-lg font-semibold tabular-nums ${result.closingCashCents < 0 ? 'text-danger' : 'text-primary'}`}>{euros(result.closingCashCents, locale)}</dd></div>
                </dl>
              </article>
            );
          })}
        </div>
      </section>

      <section className="overflow-hidden rounded-[1.75rem] border border-border bg-card">
        <div className="border-b border-border p-5">
          <h2 className="text-xl font-bold">{gl ? 'Detalle mensual · escenario base' : 'Detalle mensual · escenario base'}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{gl ? 'Táboa alternativa accesible cos nacementos, vendas e tesourería.' : 'Tabla accesible con nacimientos, ventas y tesorería.'}</p>
        </div>
        <div className="overflow-x-auto lg:overflow-visible">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="gandeo-table-sticky-head bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="p-3">Mes</th><th className="p-3">Nacimientos</th><th className="p-3">Ventas</th><th className="p-3">Facturación</th><th className="p-3">Gastos</th><th className="p-3">Caja final</th></tr></thead>
            <tbody>{results[1].months.map((month) => <tr key={month.month} className="gandeo-motion-table-row border-t border-border/70"><td className="p-3 font-semibold">{month.month}</td><td className="p-3 tabular-nums">{month.births}</td><td className="p-3 tabular-nums">{month.calvesSold}</td><td className="p-3 tabular-nums">{euros(month.revenueCents, locale)}</td><td className="p-3 tabular-nums">{euros(month.variableCostsCents + month.fixedCostsCents, locale)}</td><td className="p-3 font-semibold tabular-nums">{euros(month.closingCashCents, locale)}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <p className="rounded-2xl bg-muted/45 p-4 text-xs leading-5 text-muted-foreground">
        {gl ? 'Esta previsión é unha ferramenta de planificación e non substitúe a revisión da asesoría nin unha presentación fiscal.' : 'Esta previsión es una herramienta de planificación y no sustituye la revisión de la asesoría ni una presentación fiscal.'}
        {' '}
        <Link href={`/${locale}/dashboard/economy/accounting?farm=${farmId}`} className="font-bold text-primary underline-offset-4 hover:underline">
          {gl ? 'Abrir informe financeiro completo' : 'Abrir informe financiero completo'}
        </Link>
      </p>
    </div>
  );
}
