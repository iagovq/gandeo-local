import Link from 'next/link';
import { ArrowUpRight, Coins } from 'lucide-react';

import type { Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import type { Messages } from '@/lib/i18n/request';

export function ProductionCostsPreview({
  locale,
  farmId,
  labels,
}: {
  locale: Locale;
  farmId: string;
  labels: Messages['dashboard']['productionCosts'];
}) {
  return (
    <section className="mt-8 rounded-[1.75rem] border border-primary/20 bg-gradient-to-br from-success-muted via-card to-surface-raised p-6 shadow-sm md:p-8">
      <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="flex items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/15">
            <Coins className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{labels.eyebrow}</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight md:text-3xl">{labels.title}</h2>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">{labels.previewDescription}</p>
          </div>
        </div>
        <Link
          href={`${localizePath(locale, '/dashboard/economy/production-costs')}?farm=${encodeURIComponent(farmId)}`}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-sm transition hover:-translate-y-0.5 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          {labels.open}
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
