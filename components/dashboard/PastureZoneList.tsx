'use client';

import { Pencil, Trash2 } from 'lucide-react';

import { deletePastureZoneAction } from '@/app/dashboard/actions';
import type { PastureLabels } from '@/components/dashboard/PastureFormFields';
import type { Locale } from '@/lib/i18n/config';
import type { PastureZone, PastureZoneKind } from '@/lib/domain/pastures/pasture-zone.types';

type PastureZoneListProps = {
  zones: readonly PastureZone[];
  locale: Locale;
  farmId: string;
  pastureId: string;
  labels: PastureLabels;
  canEdit: boolean;
  onEdit: (zone: PastureZone) => void;
};

function kindLabel(kind: PastureZoneKind, labels: PastureLabels) {
  return kind === 'grazing'
    ? labels.zoneGrazing
    : kind === 'regeneration'
      ? labels.zoneRegeneration
      : kind === 'reserve'
        ? labels.zoneReserve
        : labels.zoneOther;
}

function kindClass(kind: PastureZoneKind) {
  return kind === 'regeneration'
    ? 'bg-amber-400/15 text-amber-300'
    : kind === 'reserve'
      ? 'bg-sky-400/15 text-sky-300'
      : kind === 'other'
        ? 'bg-violet-400/15 text-violet-300'
        : 'bg-primary/15 text-primary';
}

export function PastureZoneList({ zones, locale, farmId, pastureId, labels, canEdit, onEdit }: PastureZoneListProps) {
  const formatter = new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { maximumFractionDigits: 4 });

  if (zones.length === 0) {
    return <p className="rounded-2xl border border-dashed border-border bg-background/50 p-4 text-sm text-muted-foreground">{labels.zoneEmpty}</p>;
  }

  return (
    <div className="grid gap-2">
      {zones.map((zone) => (
        <article key={zone.id} className="rounded-2xl border border-border bg-background px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h5 className="truncate text-sm font-bold text-foreground">{zone.name}</h5>
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] ${kindClass(zone.kind)}`}>{kindLabel(zone.kind, labels)}</span>
              </div>
              <p className="mt-1 text-xs font-semibold text-muted-foreground">{labels.zoneArea}: <span className="text-foreground">{formatter.format(zone.areaHa)} ha</span></p>
              {zone.notes ? <p className="mt-1 text-xs leading-5 text-muted-foreground">{zone.notes}</p> : null}
            </div>
            {canEdit ? (
              <div className="flex shrink-0 items-center gap-1">
                <button type="button" onClick={() => onEdit(zone)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-bold text-primary transition hover:border-primary/40 hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary">
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  {labels.zoneEdit}
                </button>
                <form action={deletePastureZoneAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="farmId" value={farmId} />
                  <input type="hidden" name="pastureId" value={pastureId} />
                  <input type="hidden" name="zoneId" value={zone.id} />
                  <button type="submit" onClick={(event) => { if (!window.confirm(labels.zoneDeleteConfirm)) event.preventDefault(); }} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-danger/30 px-3 text-xs font-bold text-danger transition hover:bg-danger-muted focus:outline-none focus:ring-2 focus:ring-danger" aria-label={`${labels.zoneDelete}: ${zone.name}`}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">{labels.zoneDelete}</span>
                  </button>
                </form>
              </div>
            ) : null}
          </div>
        </article>
      ))}
    </div>
  );
}
