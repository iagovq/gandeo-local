'use client';

import { Check, RotateCcw, Undo2, X } from 'lucide-react';
import { useFormStatus } from 'react-dom';

import { createPastureZoneAction } from '@/app/dashboard/actions';
import type { PastureLabels } from '@/components/dashboard/PastureFormFields';
import type { Locale } from '@/lib/i18n/config';
import type { Pasture } from '@/lib/domain/pastures/pasture.types';
import type { GeoJsonPosition } from '@/lib/domain/pastures/pasture-zone.types';

type PastureMapZoneCreatePanelProps = {
  pasture: Pasture;
  farmId: string;
  locale: Locale;
  labels: PastureLabels;
  points: readonly GeoJsonPosition[];
  areaHectares: number | null;
  readyToName: boolean;
  error: string | null;
  onFinish: () => void;
  onUndo: () => void;
  onReset: () => void;
  onCancel: () => void;
};

export function PastureMapZoneCreatePanel({ pasture, farmId, locale, labels, points, areaHectares, readyToName, error, onFinish, onUndo, onReset, onCancel }: PastureMapZoneCreatePanelProps) {
  const boundaryGeojson = points.length >= 3
    ? { type: 'Polygon', coordinates: [[...points, points[0]]] }
    : { type: 'Polygon', coordinates: [] };

  return (
    <aside data-pasture-zone-map-create-panel role="dialog" aria-labelledby="pasture-zone-map-create-title" className="absolute bottom-4 left-4 right-4 z-30 max-h-[calc(100%-8rem)] overflow-y-auto rounded-2xl border border-white/35 bg-[#102017]/96 p-4 text-white shadow-2xl backdrop-blur-xl sm:left-4 sm:right-auto sm:w-[min(26rem,calc(100vw-2rem))]">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">{labels.zonesTitle}</p>
          <h3 id="pasture-zone-map-create-title" className="mt-1 text-lg font-extrabold">{labels.zoneStart}</h3>
          <p className="mt-1 text-xs leading-5 text-white/70">{labels.zonePointHint}</p>
          <p className="mt-1 truncate text-[11px] font-semibold text-white/55">{pasture.name}</p>
        </div>
        <button type="button" onClick={onCancel} aria-label={labels.zoneCancel} title={labels.zoneCancel} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-primary"><X className="h-4 w-4" aria-hidden="true" /></button>
      </header>

      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2.5">
        <p className="text-xs font-bold">{points.length} {labels.zonePoints}</p>
        <p className="text-xs font-bold text-primary">{areaHectares == null ? '—' : `${new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { maximumFractionDigits: 4 }).format(areaHectares)} ha`}</p>
      </div>

      {error ? <p role="alert" className="mt-3 rounded-xl border border-danger/35 bg-danger/15 px-3 py-2.5 text-xs font-semibold text-red-100">{error}</p> : null}

      {!readyToName ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={onUndo} disabled={points.length === 0} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-3 text-xs font-bold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"><Undo2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />{labels.zoneUndo}</button>
          <button type="button" onClick={onReset} disabled={points.length === 0} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-3 text-xs font-bold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"><RotateCcw className="h-3.5 w-3.5 text-primary" aria-hidden="true" />{labels.zoneReset}</button>
          <button type="button" onClick={onFinish} disabled={points.length < 3} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"><Check className="h-3.5 w-3.5" aria-hidden="true" />{labels.zoneFinish}</button>
        </div>
      ) : (
        <form action={createPastureZoneAction} className="mt-3 grid gap-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="farmId" value={farmId} />
          <input type="hidden" name="pastureId" value={pasture.id} />
          <input type="hidden" name="kind" value="grazing" />
          <input type="hidden" name="boundaryGeojson" value={JSON.stringify(boundaryGeojson)} readOnly />
          <label className="grid gap-1.5 text-xs font-bold text-white">
            <span>{labels.zoneName}</span>
            <input required autoFocus name="name" placeholder={labels.zoneNamePlaceholder} className="h-11 rounded-xl border border-white/20 bg-white/[0.08] px-3 text-sm font-normal text-white outline-none transition placeholder:text-white/45 focus:border-primary focus:ring-2 focus:ring-primary/30" />
          </label>
          <div className="flex flex-wrap gap-2">
            <SaveZoneButton label={labels.zoneSave} savingLabel={labels.zoneSaving} />
            <button type="button" onClick={onReset} className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/20 px-4 text-xs font-bold text-white transition hover:bg-white/10">{labels.zoneReset}</button>
          </div>
        </form>
      )}
    </aside>
  );
}

function SaveZoneButton({ label, savingLabel }: { label: string; savingLabel: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} aria-busy={pending} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-4 text-xs font-bold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-wait disabled:opacity-60"><Check className="h-3.5 w-3.5" aria-hidden="true" />{pending ? savingLabel : label}</button>;
}
