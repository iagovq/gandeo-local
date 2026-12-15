import { formatMilkScope } from '@/components/dashboard/dairy/dairy-formatters';
import type { DairyAnalyticsSnapshot } from '@/lib/domain/dairy-analytics/dairy-analytics.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

export function DairyAnalyticsPanel({
  snapshot,
  locale,
  labels,
}: {
  snapshot: DairyAnalyticsSnapshot;
  locale: Locale;
  labels: Messages['dashboard']['dairy'];
}) {
  const gl = locale === 'gl';
  const { production, margin } = snapshot;
  const format = (value: number | null, suffix = '') =>
    value === null
      ? '—'
      : `${new Intl.NumberFormat(gl ? 'gl-ES' : 'es-ES', { maximumFractionDigits: 2 }).format(value)}${suffix}`;

  // Build chronological 14-day daily production trend from confirmed records
  const dailyMap = new Map<string, number>();
  for (const record of snapshot.confirmedRecords) {
    dailyMap.set(record.recordDate, (dailyMap.get(record.recordDate) ?? 0) + record.liters);
  }
  const trendDays = [...dailyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14);
  const maxTrendLiters = trendDays.reduce((max, [, liters]) => Math.max(max, liters), 0);

  return (
    <section className="min-w-0 rounded-[1.75rem] border border-border bg-card p-5 shadow-sm sm:p-6">
      <h2 className="text-2xl font-bold">{labels.analytics.title}</h2>
      {production.status === 'insufficient_data' ? (
        <p className="mt-4 rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          {labels.common.insufficient}
        </p>
      ) : null}

      <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-2xl bg-muted/50 p-4"><dt className="text-xs text-muted-foreground">{labels.analytics.average7}</dt><dd className="mt-2 text-xl font-bold tabular-nums">{format(production.average7DaysLiters, ' L')}</dd></div>
        <div className="rounded-2xl bg-muted/50 p-4"><dt className="text-xs text-muted-foreground">{labels.analytics.average30}</dt><dd className="mt-2 text-xl font-bold tabular-nums">{format(production.average30DaysLiters, ' L')}</dd></div>
        <div className="rounded-2xl bg-muted/50 p-4"><dt className="text-xs text-muted-foreground">{labels.analytics.peak}</dt><dd className="mt-2 text-xl font-bold tabular-nums">{format(production.observedPeak?.liters ?? null, ' L')}</dd></div>
        <div className="rounded-2xl bg-muted/50 p-4"><dt className="text-xs text-muted-foreground">{labels.analytics.coverage}</dt><dd className="mt-2 text-xl font-bold tabular-nums">{format(production.coverage30DaysPercent, '%')}</dd></div>
        <div className="col-span-2 rounded-2xl bg-primary/10 p-4 lg:col-span-1"><dt className="text-xs text-muted-foreground">{labels.analytics.margin}</dt><dd className="mt-2 text-xl font-bold tabular-nums">{margin.status === 'available' ? format(margin.marginCentsPerLiter, ' c/l') : labels.common.insufficient}</dd></div>
      </dl>

      {trendDays.length >= 2 && maxTrendLiters > 0 ? (
        <div className="mt-5 rounded-2xl border border-border bg-muted/25 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {gl ? 'Evolución diaria recente (litros confirmados)' : 'Evolución diaria reciente (litros confirmados)'}
            </p>
            <span className="text-xs font-medium text-muted-foreground">
              {trendDays.length} {gl ? 'días con dato' : 'días con dato'}
            </span>
          </div>
          <div className="mt-4 flex h-32 items-end gap-1.5 sm:gap-2" role="list" aria-label={gl ? 'Evolución diaria de litros' : 'Evolución diaria de litros'}>
            {trendDays.map(([date, liters]) => {
              const heightPct = Math.max(10, Math.round((liters / maxTrendLiters) * 100));
              return (
                <div
                  key={date}
                  role="listitem"
                  title={`${date}: ${format(liters, ' L')}`}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                >
                  <span className="hidden text-[10px] font-medium tabular-nums text-muted-foreground sm:block">
                    {Math.round(liters)}
                  </span>
                  <div
                    className="w-full rounded-t-lg bg-primary/80 transition hover:bg-primary"
                    style={{ height: `${heightPct}%` }}
                  />
                  <span className="text-[10px] tabular-nums text-muted-foreground">
                    {date.slice(8, 10)}/{date.slice(5, 7)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="mt-5 overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <caption className="sr-only">{labels.analytics.title}</caption>
          <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3">{labels.common.date}</th>
              <th className="px-4 py-3">{labels.operations.scope}</th>
              <th className="px-4 py-3">{labels.operations.liters}</th>
              <th className="px-4 py-3">{labels.common.status}</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.confirmedRecords.slice(0, 12).map((record) => (
              <tr className="border-t border-border" key={record.id}>
                <td className="px-4 py-3 tabular-nums">{record.recordDate}</td>
                <td className="px-4 py-3">{formatMilkScope(record.scope, locale)}</td>
                <td className="px-4 py-3 font-semibold tabular-nums">{format(record.liters, ' L')}</td>
                <td className="px-4 py-3">{labels.common.measured}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {production.missingDates.length} {gl ? 'días sen cobertura nos últimos 30' : 'días sin cobertura en los últimos 30'}.
      </p>
    </section>
  );
}
