'use client';

import { ArrowUpRight, Check, ChevronDown, ClipboardPenLine, History, Paperclip } from 'lucide-react';

import { resolveCuadernoTaskAction } from '@/app/dashboard/actions';
import type { CuadernoEntry } from '@/lib/domain/cuaderno/cuaderno-entries';
import type { Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import type { PastureLabels } from '@/components/dashboard/PastureFormFields';
import { DashboardContextLink } from '@/components/navigation/DashboardContextLink';

type PastureActivityTimelineProps = {
  pastureId: string;
  farmId: string;
  locale: Locale;
  entries: CuadernoEntry[];
  labels: PastureLabels;
  canEdit: boolean;
  variant?: 'default' | 'map-drawer';
  showRegisterAction?: boolean;
  collapsible?: boolean;
};

export function PastureActivityTimeline({ pastureId, farmId, locale, entries, labels, canEdit, variant = 'default', showRegisterAction = true, collapsible = false }: PastureActivityTimelineProps) {
  const visibleEntries = entries.slice(0, 5);
  const drawerVariant = variant === 'map-drawer';
  const returnTo = `${localizePath(locale, '/dashboard/pastures')}?farm=${encodeURIComponent(farmId)}`;
  const notebookParams = new URLSearchParams({ farm: farmId, returnTo });
  const notebookHref = `${localizePath(locale, '/dashboard/cuaderno')}?${notebookParams.toString()}`;
  const shellClass = `${drawerVariant ? 'mt-3 rounded-xl border-white/10 bg-white/[0.045]' : 'mt-4 rounded-2xl border-primary/20 bg-primary/[0.04]'} group overflow-hidden border`;
  const headingBorderClass = drawerVariant ? 'border-white/10' : 'border-primary/15';
  const heading = <ActivityHeading id={`pasture-activity-title-${pastureId}`} labels={labels} drawerVariant={drawerVariant} />;
  const actions = <ActivityActions pastureId={pastureId} canEdit={canEdit} drawerVariant={drawerVariant} showRegisterAction={showRegisterAction} labels={labels} href={notebookHref} returnTo={returnTo} />;
  const body = <ActivityEntries entries={visibleEntries} labels={labels} locale={locale} farmId={farmId} canEdit={canEdit} drawerVariant={drawerVariant} />;

  if (collapsible) {
    return (
      <details data-pasture-activity-disclosure className={shellClass} aria-labelledby={`pasture-activity-title-${pastureId}`}>
        <summary className={`${drawerVariant ? 'border-white/10' : 'border-primary/15'} flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary [&::-webkit-details-marker]:hidden`}>
          {heading}
          <ChevronDown className="h-4 w-4 shrink-0 text-primary transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className={`${headingBorderClass} border-t`}>
          <div className="flex justify-end p-3 pb-0">{actions}</div>
          {body}
        </div>
      </details>
    );
  }

  return (
    <section className={shellClass} aria-labelledby={`pasture-activity-title-${pastureId}`}>
      <div className={`${headingBorderClass} flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-start sm:justify-between`}>
        {heading}
        <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
      </div>
      {body}
    </section>
  );
}

function ActivityHeading({ id, labels, drawerVariant }: { id: string; labels: PastureLabels; drawerVariant: boolean }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><History className="h-4 w-4" aria-hidden="true" /></span>
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">{labels.activityControlEyebrow}</p>
        <h4 id={id} className={`${drawerVariant ? 'text-white' : 'text-foreground'} mt-1 text-base font-extrabold`}>{labels.activityControlTitle}</h4>
        <p className={`${drawerVariant ? 'text-white/65' : 'text-muted-foreground'} mt-1 text-xs leading-5`}>{labels.activityControlText}</p>
      </div>
    </div>
  );
}

function ActivityActions({ pastureId, canEdit, drawerVariant, showRegisterAction, labels, href, returnTo }: { pastureId: string; canEdit: boolean; drawerVariant: boolean; showRegisterAction: boolean; labels: PastureLabels; href: string; returnTo: string }) {
  function openActivityForm() {
    window.dispatchEvent(new CustomEvent('gandeo:pasture-action', {
      detail: { action: 'activity', pastureId },
    }));
  }

  return (
    <div className="flex shrink-0 flex-wrap gap-2">
      {canEdit && showRegisterAction ? <button type="button" onClick={openActivityForm} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-bold text-primary-foreground transition hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary"><ClipboardPenLine className="h-3.5 w-3.5" aria-hidden="true" />{labels.activityControlAction}</button> : null}
      <DashboardContextLink href={href} returnTo={returnTo} className={`${drawerVariant ? 'border-white/20 bg-white/10 text-white hover:bg-white/15' : 'border-border bg-card text-primary hover:border-primary/50 hover:bg-muted'} inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition`}><span className="hidden sm:inline">{labels.activityControlOpen}</span><ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only sm:hidden">{labels.activityControlOpen}</span></DashboardContextLink>
    </div>
  );
}

function ActivityEntries({ entries, labels, locale, farmId, canEdit, drawerVariant }: { entries: CuadernoEntry[]; labels: PastureLabels; locale: Locale; farmId: string; canEdit: boolean; drawerVariant: boolean }) {
  if (entries.length === 0) {
    return <div className="p-4"><p className={`${drawerVariant ? 'border-white/15 bg-white/5 text-white/65' : 'border-primary/20 bg-card/60 text-muted-foreground'} rounded-xl border border-dashed p-4 text-sm leading-6`}>{labels.activityControlEmpty}</p></div>;
  }

  return (
    <ol>
      {entries.map((entry) => (
        <li key={`${entry.source}-${entry.id}`} className={`${drawerVariant ? 'border-white/10' : 'border-primary/10'} flex min-w-0 items-start gap-3 border-b p-3.5 last:border-b-0 sm:p-4`}>
          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-card text-sm shadow-sm" aria-hidden="true">{entry.icon}</span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <strong className={`${drawerVariant ? 'text-white' : 'text-foreground'} min-w-0 truncate text-sm`}>{entry.description}</strong>
              {entry.status ? <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${entry.status === 'active' || entry.status === 'in_progress' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>{statusLabel(entry.status, labels)}</span> : null}
            </div>
            <p className={`${drawerVariant ? 'text-white/65' : 'text-muted-foreground'} mt-1 truncate text-xs`}>{entry.title}</p>
            {entry.evidenceCount || entry.evidenceAssets?.length || entry.source === 'field_task' ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {entry.evidenceCount ? <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary"><Paperclip className="h-3 w-3" aria-hidden="true" />{entry.evidenceCount}</span> : null}
                {entry.evidenceAssets?.map((asset) => <a key={asset.id} href={`/api/evidence/${encodeURIComponent(asset.id)}`} target="_blank" rel="noreferrer" className="max-w-full truncate rounded-full border border-primary/20 bg-card px-2 py-1 text-[10px] font-bold text-primary hover:bg-primary/10">{asset.originalFilename}</a>)}
                {entry.source === 'field_task' && entry.entityId && canEdit ? (
                  <form action={resolveCuadernoTaskAction} className="ml-auto">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="farmId" value={farmId} />
                    <input type="hidden" name="alertId" value={entry.entityId} />
                    <button type="submit" className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1.5 text-[10px] font-bold text-primary-foreground transition hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary"><Check className="h-3 w-3" aria-hidden="true" />{labels.resolveTask}</button>
                  </form>
                ) : null}
              </div>
            ) : null}
          </div>
          <time className={`${drawerVariant ? 'text-white/50' : 'text-muted-foreground'} shrink-0 text-[10px] font-medium`} dateTime={entry.occurredAt}>{formatDate(entry.occurredAt, locale)}</time>
        </li>
      ))}
    </ol>
  );
}

function statusLabel(status: string, labels: PastureLabels) {
  if (status === 'planned') return labels.statusPlanned;
  if (status === 'in_progress') return labels.statusInProgress;
  if (status === 'completed') return labels.statusCompleted;
  if (status === 'cancelled') return labels.statusCancelled;
  if (status === 'active') return labels.statusActive;
  return status;
}

function formatDate(value: string, locale: Locale) {
  const date = value.includes('T') || value.includes('Z') ? new Date(value) : new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { day: '2-digit', month: 'short' }).format(date);
}
