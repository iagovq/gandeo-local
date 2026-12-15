'use client';

import { ChevronDown, ExternalLink, FileChartColumnIncreasing } from 'lucide-react';
import { useId, useState } from 'react';

import { DashboardContextLink } from '@/components/navigation/DashboardContextLink';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';
import { localizePath } from '@/lib/i18n/navigation';

export function OperationalReportsPreview({
  locale,
  farmId,
  labels,
}: {
  locale: Locale;
  farmId: string;
  labels: Messages['dashboard']['operationalReports'];
}) {
  const [open, setOpen] = useState(false);
  const panelId = `operational-reports-preview-${useId().replace(/:/g, '')}`;
  const returnTo = `${localizePath(locale, '/dashboard/tools')}?farm=${encodeURIComponent(farmId)}#operational-reports`;
  const reportParams = new URLSearchParams({
    farm: farmId,
    returnTo,
  });
  const reportsHref = `${localizePath(locale, '/dashboard/tools/reports')}?${reportParams.toString()}`;

  return (
    <section
      id="operational-reports"
      className="gandeo-surface min-w-0 overflow-hidden rounded-[2rem] border border-border bg-card shadow-sm"
      aria-label={labels.previewEyebrow}
    >
      <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:p-7">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((current) => !current)}
          className="group flex min-w-0 flex-1 items-center gap-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ring"
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/12 text-primary ring-1 ring-inset ring-primary/15">
            <FileChartColumnIncreasing className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-bold uppercase tracking-[0.18em] text-primary/80">{labels.previewEyebrow}</span>
            <span className="mt-1 block text-xl font-extrabold tracking-tight text-foreground md:text-2xl">{labels.previewTitle}</span>
            <span className="mt-2 block max-w-3xl text-sm leading-6 text-muted-foreground">{labels.previewText}</span>
            <span className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground">
              <span>{labels.templateCount}</span>
              <span>{labels.customCount}</span>
            </span>
          </span>
          <ChevronDown
            className={`ml-auto h-5 w-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${open ? 'rotate-180 text-primary' : 'group-hover:text-primary'}`}
            aria-hidden="true"
          />
        </button>

        <DashboardContextLink
          href={reportsHref}
          returnTo={returnTo}
          prefetch
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:self-center"
        >
          {labels.previewAction}
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </DashboardContextLink>
      </div>

      <div id={panelId} hidden={!open} className="border-t border-border bg-background/35 px-5 pb-5 pt-5 md:px-7 md:pb-7">
        <h3 className="mb-3 text-sm font-bold text-foreground">{labels.panelTitle}</h3>
        <div className="grid gap-3 md:grid-cols-3">
          {[labels.reproductiveTemplate, labels.calfTemplate, labels.growthTemplate, labels.maternalTemplate, labels.grazingTemplate, labels.lotHistoryTemplate].map((template) => (
            <article key={template.title} className="min-w-0 rounded-2xl border border-border bg-card/70 p-4">
              <h4 className="font-bold text-foreground">{template.title}</h4>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{template.description}</p>
            </article>
          ))}
          <article className="min-w-0 rounded-2xl border border-border bg-card/70 p-4">
            <h4 className="font-bold text-foreground">{labels.customTitle}</h4>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{labels.customDescription}</p>
          </article>
        </div>
        <p className="mt-4 border-t border-border pt-4 text-xs font-semibold text-muted-foreground">{labels.previewFormats}</p>
      </div>
    </section>
  );
}
