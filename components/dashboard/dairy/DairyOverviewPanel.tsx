import { Droplets, FlaskConical, ShieldAlert } from 'lucide-react';

import type { DairyOperationsSnapshot } from '@/lib/domain/dairy-core/dairy-core.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type Labels = Messages['dashboard']['dairy'];

function number(value: number, locale: Locale, digits = 1) {
  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    maximumFractionDigits: digits,
  }).format(value);
}

export function DairyOverviewPanel({
  section,
  snapshot,
  locale,
  labels,
}: {
  section: 'production' | 'quality' | 'withdrawals';
  snapshot: DairyOperationsSnapshot;
  locale: Locale;
  labels: Labels;
}) {
  const gl = locale === 'gl';
  const production = snapshot.summary.production;
  const sample = snapshot.summary.latestSample;
  const litersPerCow =
    production.liters !== null && production.liters > 0 && snapshot.summary.cowsInMilk > 0
      ? production.liters / snapshot.summary.cowsInMilk
      : null;

  if (section === 'production') {
    return (
      <section className="h-full rounded-[1.75rem] border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-primary">{labels.eyebrow}</p>
            <h2 className="mt-1 text-xl font-bold text-foreground">{labels.overview.production}</h2>
          </div>
          <Droplets className="h-7 w-7 text-primary" aria-hidden="true" />
        </div>
        <p className="mt-6 text-4xl font-extrabold tracking-tight tabular-nums text-foreground">
          {production.liters === null ? '—' : number(production.liters, locale)}
          <span className="ml-2 text-base font-semibold text-muted-foreground">{labels.common.liters}</span>
        </p>
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-muted/50 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{labels.overview.cowsInMilk}</p>
            <p className="mt-1.5 text-xl font-bold tabular-nums">{snapshot.summary.cowsInMilk}</p>
          </div>
          <div className="rounded-2xl bg-muted/50 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{gl ? 'L / vaca' : 'L / vaca'}</p>
            <p className="mt-1.5 text-xl font-bold tabular-nums">{litersPerCow === null ? '—' : number(litersPerCow, locale, 1)}</p>
          </div>
          <div className="rounded-2xl bg-muted/50 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{labels.overview.coverage}</p>
            <p className="mt-1.5 text-xl font-bold tabular-nums">{number(production.coveragePercent, locale, 0)}%</p>
          </div>
        </div>
        <p className="mt-4 text-xs font-medium text-muted-foreground">
          {production.source === 'measured' ? labels.common.measured : production.source === 'insufficient_data' ? labels.common.insufficient : labels.common.derived}
        </p>
      </section>
    );
  }

  if (section === 'quality') {
    const fatProteinRatio =
      sample && typeof sample.fatPercent === 'number' && sample.fatPercent > 0 && typeof sample.proteinPercent === 'number' && sample.proteinPercent > 0
        ? sample.fatPercent / sample.proteinPercent
        : null;

    return (
      <section className="h-full rounded-[1.75rem] border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-foreground">{labels.overview.quality}</h2>
          <FlaskConical className="h-7 w-7 text-primary" aria-hidden="true" />
        </div>
        {sample ? (
          <>
            <dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-muted/50 p-4"><dt className="text-xs text-muted-foreground">{labels.overview.fat}</dt><dd className="mt-1 text-xl font-bold tabular-nums">{sample.fatPercent == null ? '—' : `${number(sample.fatPercent, locale, 2)}%`}</dd></div>
              <div className="rounded-2xl bg-muted/50 p-4"><dt className="text-xs text-muted-foreground">{labels.overview.protein}</dt><dd className="mt-1 text-xl font-bold tabular-nums">{sample.proteinPercent == null ? '—' : `${number(sample.proteinPercent, locale, 2)}%`}</dd></div>
              <div className="rounded-2xl bg-muted/50 p-4"><dt className="text-xs text-muted-foreground">{labels.overview.somaticCells}</dt><dd className="mt-1 text-xl font-bold tabular-nums">{sample.somaticCellsPerMl == null ? '—' : number(sample.somaticCellsPerMl, locale, 0)}</dd></div>
            </dl>
            {fatProteinRatio !== null ? (
              <p className="mt-3 text-xs text-muted-foreground">
                {gl ? 'Ratio Graxa / Proteína' : 'Ratio Grasa / Proteína'}:{' '}
                <strong className="font-semibold text-foreground tabular-nums">{number(fatProteinRatio, locale, 2)}</strong>
              </p>
            ) : null}
          </>
        ) : <p className="mt-6 text-sm text-muted-foreground">{labels.common.empty}</p>}
      </section>
    );
  }

  return (
    <section className="h-full rounded-[1.75rem] border border-border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-foreground">{labels.overview.withdrawals}</h2>
        <ShieldAlert className="h-7 w-7 text-warning" aria-hidden="true" />
      </div>
      <p className="mt-6 text-4xl font-extrabold tracking-tight tabular-nums">{snapshot.summary.activeExclusions}</p>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">{labels.overview.withdrawalHelp}</p>
    </section>
  );
}
