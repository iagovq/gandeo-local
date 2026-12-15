import Link from 'next/link';
import { FileSpreadsheet, FileUp, PawPrint, ReceiptText } from 'lucide-react';
import { GandinoIcon } from '@/components/icons/GandinoIcon';

import type { Messages } from '@/lib/i18n/request';
import type { Locale } from '@/lib/i18n/config';
import { ImportAnimalsModal } from '@/components/dashboard/ImportAnimalsModal';

type EmptyFarmDashboardProps = {
  labels: Messages['onboarding']['emptyState'];
  animalsHref: string;
  documentsHref: string;
  economyHref: string;
  locale: Locale;
  farmId: string;
  animalLabels: Messages['dashboard']['animals'];
};

const actions = [
  { key: 'animals', icon: PawPrint },
  { key: 'documents', icon: FileUp },
  { key: 'economy', icon: ReceiptText },
] as const;

const actionCardClassName = 'group flex h-full min-h-[18rem] flex-col rounded-2xl border border-border bg-background/80 p-5 text-left transition hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function EmptyFarmDashboard({
  labels,
  animalsHref,
  documentsHref,
  economyHref,
  locale,
  farmId,
  animalLabels,
}: EmptyFarmDashboardProps) {
  const hrefs = { animals: animalsHref, documents: documentsHref, economy: economyHref };

  return (
    <section aria-labelledby="empty-farm-title" className="mx-auto w-full max-w-5xl pb-24">
      <div className="relative overflow-hidden rounded-[2rem] border border-primary/20 bg-card px-5 py-8 shadow-[0_24px_80px_-48px_hsl(var(--primary))] sm:px-8 sm:py-10">
        <div aria-hidden="true" className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-primary/10 blur-3xl" />
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{labels.eyebrow}</p>
        <h1 id="empty-farm-title" className="mt-3 max-w-2xl text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {labels.title}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
          {labels.text}
        </p>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {actions.map(({ key, icon: Icon }, index) => (
            <Link
              key={key}
              href={hrefs[key]}
              className={actionCardClassName}
            >
              <span className="flex w-full items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="text-xs font-bold text-muted-foreground">0{index + 1}</span>
              </span>
              <strong className="mt-5 flex min-h-[3rem] items-start text-base leading-6 text-foreground">{labels.actions[key].title}</strong>
              <span className="mt-2 block min-h-[6rem] text-sm leading-6 text-muted-foreground">{labels.actions[key].text}</span>
            </Link>
          ))}
          <ImportAnimalsModal locale={locale} farmId={farmId} labels={animalLabels} trigger={(
            <>
              <span className="flex w-full items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/12 text-primary"><FileSpreadsheet aria-hidden="true" className="h-5 w-5" /></span>
                <span className="text-xs font-bold text-muted-foreground">04</span>
              </span>
              <strong className="mt-5 flex min-h-[3rem] items-start text-base leading-6 text-foreground">{labels.actions.importAnimals.title}</strong>
              <span className="mt-2 block min-h-[6rem] text-sm leading-6 text-muted-foreground">{labels.actions.importAnimals.text}</span>
            </>
          )} />
        </div>
      </div>

      <div className="mt-4 flex items-start gap-3 rounded-2xl border border-border bg-muted/35 px-4 py-3.5">
        <GandinoIcon aria-hidden="true" size={22} className="mt-0.5 shrink-0" />
        <p className="text-sm leading-6 text-muted-foreground"><strong className="text-foreground">{labels.assistantTitle}</strong> {labels.assistantText}</p>
      </div>
    </section>
  );
}
