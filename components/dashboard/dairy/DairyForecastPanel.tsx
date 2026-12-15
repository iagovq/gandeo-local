'use client';

import { useState } from 'react';
import { TrendingUp } from 'lucide-react';

import { createDairyForecastAction } from '@/app/dashboard/dairy.actions';
import { DairyActionModal } from '@/components/dashboard/dairy/DairyActionModal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { DairyForecastSnapshot } from '@/lib/domain/dairy-analytics/dairy-analytics.types';
import type { DairyForecastResult } from '@/lib/domain/forecast/forecast.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

const field = 'mt-1 min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/30';

export function DairyForecastPanel({
  farmId,
  locale,
  forecasts,
  labels,
  suggestedMonthlyLiters = 0,
}: {
  farmId: string;
  locale: Locale;
  forecasts: DairyForecastSnapshot[];
  labels: Messages['dashboard']['dairy'];
  suggestedMonthlyLiters?: number;
}) {
  const [open, setOpen] = useState(false);
  const latest = forecasts[0];
  const output = latest?.forecastOutput as DairyForecastResult | undefined;

  return (
    <section className="min-w-0 rounded-[1.75rem] border border-border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold">{labels.forecast.title}</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{labels.forecast.description}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition hover:bg-primary/90"
        >
          <TrendingUp className="h-4 w-4" aria-hidden="true" />
          {locale === 'gl' ? 'Novo escenario' : 'Nuevo escenario'}
        </button>
      </div>

      {output?.months?.length ? (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-border">
          <table className="w-full min-w-[45rem] text-left text-sm">
            <caption className="sr-only">{labels.forecast.title}</caption>
            <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Mes</th>
                <th className="px-4 py-3">Litros</th>
                <th className="px-4 py-3">Ingresos</th>
                <th className="px-4 py-3">Costes</th>
                <th className="px-4 py-3">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {output.months.map((month) => (
                <tr className="border-t border-border" key={month.month}>
                  <td className="px-4 py-3">{month.month}</td>
                  <td className="px-4 py-3 tabular-nums">{month.liters}</td>
                  <td className="px-4 py-3 tabular-nums">{(month.revenueCents / 100).toFixed(2)} €</td>
                  <td className="px-4 py-3 tabular-nums">{((month.variableCostsCents + month.fixedCostsCents) / 100).toFixed(2)} €</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{(month.profitCents / 100).toFixed(2)} €</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-5 text-sm text-muted-foreground">{labels.common.empty}</p>
      )}

      <DairyActionModal open={open} title={locale === 'gl' ? 'Novo escenario' : 'Nuevo escenario'} onClose={() => setOpen(false)} maxWidthClass="max-w-3xl">
        <form action={createDairyForecastAction} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <input type="hidden" name="farmId" value={farmId} />
          <input type="hidden" name="locale" value={locale} />
          <label className="text-sm font-medium">Año<input className={field} name="fiscalYear" type="number" min="2020" max="2200" defaultValue={new Date().getFullYear() + 1} required /></label>
          <label className="text-sm font-medium">Escenario<SearchableSelect className={field} name="scenario" defaultValue="base"><option value="conservative">Conservador</option><option value="base">Base</option><option value="favorable">Favorable</option></SearchableSelect></label>
          <label className="text-sm font-medium">Caja inicial (€)<input className={field} name="openingCash" type="number" min="0" step="0.01" defaultValue="0" required /></label>
          <label className="text-sm font-medium">Litros/mes<input className={field} name="monthlyLiters" type="number" min="0" step="0.01" defaultValue={suggestedMonthlyLiters} required /></label>
          <label className="text-sm font-medium">Precio (c/l)<input className={field} name="priceCentsPerLiter" type="number" min="0" step="0.01" defaultValue="46" required /></label>
          <label className="text-sm font-medium">Pienso (c/l)<input className={field} name="feedCostCentsPerLiter" type="number" min="0" step="0.01" defaultValue="19" required /></label>
          <label className="text-sm font-medium">Otros variables (c/l)<input className={field} name="otherVariableCostCentsPerLiter" type="number" min="0" step="0.01" defaultValue="7" required /></label>
          <label className="text-sm font-medium">Costes fijos/mes (€)<input className={field} name="monthlyFixedCosts" type="number" min="0" step="0.01" defaultValue="2000" required /></label>
          <label className="text-sm font-medium">Cambio producción/mes (%)<input className={field} name="monthlyProductionChangePercent" type="number" min="-50" max="50" step="0.01" defaultValue="0" required /></label>
          <label className="text-sm font-medium">Cambio precio/mes (%)<input className={field} name="milkPriceChangePercent" type="number" min="-50" max="50" step="0.01" defaultValue="0" required /></label>
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium sm:col-span-2"><input type="checkbox" name="confirm" />{labels.common.saveConfirmed}</label>
          <div className="flex justify-end pt-2 sm:col-span-2">
            <button type="submit" className="min-h-11 rounded-xl bg-primary px-5 font-bold text-primary-foreground">{labels.common.saveDraft}</button>
          </div>
        </form>
      </DairyActionModal>
    </section>
  );
}
