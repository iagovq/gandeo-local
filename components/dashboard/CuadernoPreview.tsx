'use client';

import { BookOpenText, ChevronDown, ClipboardPenLine, ExternalLink } from 'lucide-react';
import { useId, useState } from 'react';

import { CuadernoEntryList } from '@/components/dashboard/CuadernoEntryList';
import { DashboardContextLink } from '@/components/navigation/DashboardContextLink';
import type { CuadernoEntry } from '@/lib/domain/cuaderno/cuaderno-entries';
import type { Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';

type CuadernoPreviewLabels = {
  eyebrow: string;
  previewTitle: string;
  previewText: string;
  entryCount: string;
  period: string;
  previewOpen: string;
  previewAction: string;
  summaryTitle: string;
  summaryEntries: string;
  summaryField: string;
  summaryTasks: string;
  summaryEvidence: string;
  emptyText: string;
};

type CuadernoPreviewProps = {
  locale: Locale;
  farmId: string;
  entries: CuadernoEntry[];
  labels: CuadernoPreviewLabels;
  open?: boolean;
  canRegisterActivity?: boolean;
};

export function CuadernoPreview({
  locale,
  farmId,
  entries,
  labels,
  open: openInitially = false,
  canRegisterActivity = false,
}: CuadernoPreviewProps) {
  const [open, setOpen] = useState(openInitially);
  const panelId = `cuaderno-preview-${useId().replace(/:/g, '')}`;
  const returnTo = `${localizePath(locale, '/dashboard/tools')}?farm=${encodeURIComponent(farmId)}#cuaderno`;
  const cuadernoParams = new URLSearchParams({
    farm: farmId,
    returnTo,
  });
  const cuadernoHref = `${localizePath(locale, '/dashboard/cuaderno')}?${cuadernoParams.toString()}`;
  const activityHref = `${cuadernoHref}#registrar-actividad`;
  const fieldCount = entries.filter((entry) => entry.category === 'field').length;
  const taskCount = entries.filter((entry) => entry.source === 'field_task').length;
  const evidenceCount = entries.filter((entry) => (entry.evidenceCount ?? 0) > 0 || (entry.evidenceAssets?.length ?? 0) > 0).length;

  return (
    <section id="cuaderno" data-cuaderno-preview className="gandeo-surface min-w-0 overflow-hidden rounded-[2rem] border border-border bg-card shadow-sm" aria-label={labels.eyebrow}>
      <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:p-7">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((current) => !current)}
          className="group flex min-w-0 flex-1 items-center gap-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ring"
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/12 text-primary ring-1 ring-inset ring-primary/15">
            <BookOpenText className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-bold uppercase tracking-[0.18em] text-primary/80">{labels.eyebrow}</span>
            <span className="mt-1 block text-xl font-extrabold tracking-tight text-foreground md:text-2xl">{labels.previewTitle}</span>
            <span className="mt-2 block max-w-3xl text-sm leading-6 text-muted-foreground">{labels.previewText}</span>
            <span className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground">
              <span>{entries.length} {labels.entryCount}</span>
              {taskCount > 0 ? <span className="text-warning">{taskCount} {labels.summaryTasks}</span> : null}
            </span>
          </span>
          <ChevronDown className={`ml-auto h-5 w-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${open ? 'rotate-180 text-primary' : 'group-hover:text-primary'}`} aria-hidden="true" />
        </button>

        <DashboardContextLink
          href={cuadernoHref}
          returnTo={returnTo}
          prefetch
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:self-center"
        >
          {labels.previewOpen}
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </DashboardContextLink>
      </div>

      <div id={panelId} hidden={!open} className="border-t border-border bg-background/35 px-5 pb-5 pt-5 md:px-7 md:pb-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted-foreground">{labels.period}</span>
          <span className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary sm:hidden">
            {entries.length} {labels.entryCount}
          </span>
        </div>
        <div className="mb-3 grid grid-cols-3 gap-2">
          <div className="min-w-0 rounded-xl border border-border bg-background px-3 py-2.5">
            <strong className="block text-base font-extrabold text-foreground">{entries.length}</strong>
            <span className="mt-1 block truncate text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{labels.summaryEntries}</span>
          </div>
          <div className="min-w-0 rounded-xl border border-border bg-background px-3 py-2.5">
            <strong className="block text-base font-extrabold text-foreground">{fieldCount}</strong>
            <span className="mt-1 block truncate text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{labels.summaryField}</span>
          </div>
          <div className="min-w-0 rounded-xl border border-border bg-background px-3 py-2.5">
            <strong className="block text-base font-extrabold text-foreground">{evidenceCount}</strong>
            <span className="mt-1 block truncate text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{labels.summaryEvidence}</span>
          </div>
        </div>
        <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 px-3 py-2">
          <span className="text-xs font-semibold text-muted-foreground">{labels.summaryTitle}</span>
          <span className="text-xs font-bold text-primary">{taskCount} {labels.summaryTasks}</span>
        </div>
        <CuadernoEntryList
          entries={entries}
          locale={locale}
          limit={6}
          emptyMessage={labels.emptyText}
          compact
        />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {canRegisterActivity ? (
            <DashboardContextLink
              href={activityHref}
              returnTo={returnTo}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-3 py-2 text-xs font-bold text-primary transition hover:border-primary/60 hover:bg-primary/10"
            >
              <ClipboardPenLine className="h-3.5 w-3.5" aria-hidden="true" />
              {labels.previewAction}
            </DashboardContextLink>
          ) : null}
        </div>
      </div>
    </section>
  );
}
