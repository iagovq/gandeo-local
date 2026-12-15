import { ArrowUpRight, BriefcaseBusiness, FileCheck2, WalletCards } from 'lucide-react';

import { DashboardContextLink } from '@/components/navigation/DashboardContextLink';
import type { EconomyPeriod } from '@/lib/domain/economy/economy-period';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';
import { formatMoney } from '@/lib/formatters/money';
import { localizePath } from '@/lib/i18n/navigation';

function periodHref(locale: Locale, farmId: string, period: EconomyPeriod) {
  const path = localizePath(locale, '/dashboard/closing');
  const params = new URLSearchParams({
    farm: farmId,
    month: String(period.month),
    year: String(period.year),
  });

  return `${path}?${params.toString()}`;
}

export function ClosingPreview({
  locale,
  farmId,
  period,
  pendingDocumentsCount,
  confirmedTransactionsCount,
  balance,
  labels,
}: {
  locale: Locale;
  farmId: string;
  period: EconomyPeriod;
  pendingDocumentsCount: number;
  confirmedTransactionsCount: number;
  balance: number;
  labels: Messages['dashboard']['closing'];
}) {
  const monthLabel = labels.months[period.month - 1] ?? String(period.month);
  const sourceHref = `${localizePath(locale, '/dashboard/economy')}?farm=${encodeURIComponent(farmId)}`;
  const hrefParams = new URLSearchParams(new URL(periodHref(locale, farmId, period), 'https://app.gandeo.com').searchParams);
  hrefParams.set('returnTo', sourceHref);
  const href = `${localizePath(locale, '/dashboard/closing')}?${hrefParams.toString()}`;
  const preview = labels.preview;

  return (
    <DashboardContextLink
      href={href}
      returnTo={sourceHref}
      prefetch
      className="group block min-w-0 rounded-[2rem] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <section className="gandeo-surface relative min-w-0 overflow-hidden rounded-[2rem] border border-border bg-card p-5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg md:p-7">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-accent via-primary to-warning opacity-80" />
        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent/12 text-accent ring-1 ring-inset ring-accent/15">
              <BriefcaseBusiness className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent/90">{labels.eyebrow}</p>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="text-xl font-extrabold tracking-tight text-foreground md:text-2xl">{labels.title}</h2>
                <span className="text-sm font-semibold text-muted-foreground">{monthLabel} {period.year}</span>
              </div>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{preview.description}</p>
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-3 md:grid-cols-3">
          <div className="min-w-0 rounded-2xl border border-border bg-background/65 p-4">
            <div className="flex items-center gap-2 text-muted-foreground">
              <FileCheck2 className="h-4 w-4 text-warning" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wide">{preview.pendingDocuments.replace('{count}', '')}</span>
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-foreground">{pendingDocumentsCount}</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-border bg-background/65 p-4">
            <div className="flex items-center gap-2 text-muted-foreground">
              <WalletCards className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wide">{preview.confirmedTransactions.replace('{count}', '')}</span>
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-foreground">{confirmedTransactionsCount}</p>
          </div>
          <div className="min-w-0 rounded-2xl border border-border bg-background/65 p-4">
            <div className="flex items-center gap-2 text-muted-foreground">
              <span className={`h-2.5 w-2.5 rounded-full ${balance >= 0 ? 'bg-primary' : 'bg-danger'}`} aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wide">{preview.balance}</span>
            </div>
            <p className={`mt-2 truncate text-xl font-extrabold tabular-nums ${balance >= 0 ? 'text-primary' : 'text-danger'}`}>
              {formatMoney(balance, { locale })}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <span
            data-testid="closing-preview-open"
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-sm transition group-hover:-translate-y-0.5 group-hover:shadow-md"
          >
            {preview.open}
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold text-muted-foreground transition group-hover:text-foreground">{labels.period}</span>
        </div>
      </section>
    </DashboardContextLink>
  );
}
