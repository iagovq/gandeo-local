'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { useState, type ReactNode } from 'react';
import { ArrowUpRight, CalendarDays, ChevronDown, ClipboardPenLine, CloudRain, Fence, MoveRight, Navigation, Scissors, Trash2, Waves, X } from 'lucide-react';
import { useFormStatus } from 'react-dom';

import { deletePastureAction, updatePastureStatusAction } from '@/app/dashboard/actions';
import { PastureActivityTimeline } from '@/components/dashboard/PastureActivityTimeline';
import type { PastureLabels } from '@/components/dashboard/PastureFormFields';
import { PastureZoneEditor } from '@/components/dashboard/PastureZoneEditor';
import { PastureZoneList } from '@/components/dashboard/PastureZoneList';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { Tooltip } from '@/components/ui/Tooltip';
import type { Locale } from '@/lib/i18n/config';
import type { Pasture, PastureQuickStatus } from '@/lib/domain/pastures/pasture.types';
import type { PastureZone } from '@/lib/domain/pastures/pasture-zone.types';
import type { CuadernoEntry } from '@/lib/domain/cuaderno/cuaderno-entries';
import type { PastureRestStatus } from '@/lib/domain/pastures/pasture-dashboard-summary';
import { getPastureCoordinates } from '@/lib/domain/pastures/pasture-coordinates';
import { directionsUrl, osmMapUrl, pastureBoundaryCentroid } from '@/lib/domain/pastures/pasture-map';
import type { WeatherSummary } from '@/lib/domain/weather/weather.types';

type PastureMapDrawerProps = {
  pasture: Pasture;
  zone: PastureZone | null;
  restStatus?: PastureRestStatus;
  weather?: WeatherSummary;
  labels: PastureLabels;
  locale: Locale;
  canEdit: boolean;
  canDelete: boolean;
  zones: PastureZone[];
  activities: CuadernoEntry[];
  portalContainer?: HTMLElement | null;
  onClose: () => void;
  onAddZone?: () => void;
  onEditSurface?: () => void;
};

function area(value: number | string | null | undefined, locale: Locale, labels: PastureLabels) {
  if (value == null || value === '') return labels.noArea;
  return `${new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { maximumFractionDigits: 2 }).format(Number(value))} ha`;
}

function date(value: string | null | undefined, locale: Locale) {
  if (!value) return null;
  const parsed = new Date(value.includes('T') ? value : `${value}T00:00:00`);
  return Number.isFinite(parsed.getTime()) ? new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { dateStyle: 'medium' }).format(parsed) : null;
}

function precipitation(weather: WeatherSummary | undefined, labels: PastureLabels) {
  if (!weather || weather.precipitation7dMm == null) return labels.weatherNoValue;
  return `${weather.precipitation7dMm.toFixed(1)} mm`;
}

function sourceLabel(pasture: Pasture, labels: PastureLabels) {
  return pasture.source === 'catastro' ? labels.sourceCatastro : labels.sourceManual;
}

function statusLabel(pasture: Pasture, restStatus: PastureRestStatus | undefined, labels: PastureLabels) {
  if (pasture.pastureStatus === 'grazing' || restStatus?.state === 'occupied') return labels.mapRestOccupied;
  if (pasture.pastureStatus === 'resting' || restStatus?.state === 'recovering' || restStatus?.state === 'recently_grazed') return labels.mapRestRecovering;
  if (pasture.pastureStatus === 'available' || restStatus?.state === 'ready') return labels.mapRestReady;
  return labels.mapRestUnknown;
}

function quickStatus(restStatus: PastureRestStatus | undefined): PastureQuickStatus | null {
  if (restStatus?.state === 'occupied') return 'grazing';
  if (restStatus?.state === 'recovering' || restStatus?.state === 'recently_grazed') return 'resting';
  if (restStatus?.state === 'ready') return 'available';
  return null;
}

export function PastureMapDrawer({ pasture, zone, restStatus, weather, labels, locale, canEdit, canDelete, zones, activities, portalContainer = null, onClose, onAddZone, onEditSurface }: PastureMapDrawerProps) {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [zoneEditorOpen, setZoneEditorOpen] = useState(false);
  const [editingZone, setEditingZone] = useState<PastureZone | null>(null);
  const reduceMotion = useReducedMotion();
  const coordinates = getPastureCoordinates(pasture) ?? pastureBoundaryCentroid(pasture.boundaryGeojson);
  const title = zone ? `${zone.name} · ${pasture.name}` : pasture.name;
  const currentLot = restStatus?.lotName ?? pasture.currentLotName ?? labels.noLot;
  const stateLabel = statusLabel(pasture, restStatus, labels);
  const selectedStatus = quickStatus(restStatus);
  const duration = restStatus?.state === 'occupied'
    ? restStatus.grazingDays == null ? labels.mapDurationUnknown : `${labels.mapGrazingDuration} · ${restStatus.grazingDays} ${labels.mapDays}`
    : restStatus?.restDays == null ? labels.mapRestUnknown : `${labels.mapRestDuration} · ${restStatus.restDays} ${labels.mapDays}`;
  const location = [pasture.placeName, pasture.municipality, pasture.province].filter(Boolean).join(' · ');

  function openAction(action: 'occupation' | 'mowing' | 'activity') {
    window.dispatchEvent(new CustomEvent('gandeo:pasture-action', { detail: { action, pastureId: pasture.id, zoneId: zone?.id ?? null, areaHectares: zone?.areaHa != null ? String(zone.areaHa) : pasture.areaHectares } }));
  }

  return (
    <motion.aside
      data-pasture-map-drawer
      role="dialog"
      aria-modal="false"
      aria-labelledby="pasture-map-drawer-title"
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 24, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 24, y: 10, scale: 0.98 }}
      transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }}
      className="absolute bottom-4 left-4 right-4 z-20 max-h-[min(38rem,calc(100%-2rem))] overflow-y-auto rounded-[1.25rem] border border-white/40 bg-[#102017]/95 p-4 text-white shadow-2xl backdrop-blur-xl sm:left-auto sm:w-[min(25rem,calc(100vw-2rem))]"
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">{labels.mapSelectedLabel}</p>
          <h3 id="pasture-map-drawer-title" className="mt-1 truncate text-lg font-extrabold">{title}</h3>
          <p className="mt-1 truncate text-xs text-white/65">{location || labels.location}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Tooltip content={`${labels.weatherRecentRain}: ${precipitation(weather, labels)}`} side="bottom"><span aria-label={`${labels.weatherRecentRain}: ${precipitation(weather, labels)}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 text-[11px] font-bold text-primary"><CloudRain className="h-4 w-4" aria-hidden="true" /><span>{precipitation(weather, labels)}</span></span></Tooltip>
          <Tooltip content={labels.close} side="bottom"><button type="button" onClick={onClose} aria-label={labels.close} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-primary"><X className="h-4 w-4" aria-hidden="true" /></button></Tooltip>
        </div>
      </header>

      {canEdit ? <PastureStatusQuickActions
        farmId={pasture.farmId}
        locale={locale}
        pastureId={pasture.id}
        selectedStatus={selectedStatus}
        currentLabel={stateLabel}
        labels={labels}
      /> : null}

      <dl className="mt-3 grid grid-cols-2 gap-2">
        <Metric label={labels.zoneArea} value={area(zone?.areaHa ?? pasture.areaHectares, locale, labels)} />
        <Metric label={labels.currentLot} value={currentLot} />
        <Metric label={labels.mapDuration} value={duration} />
      </dl>

      {restStatus?.lastGrazingEndedAt ? <p className="mt-3 flex items-center gap-2 text-xs text-white/70"><CalendarDays className="h-3.5 w-3.5 text-primary" aria-hidden="true" />{labels.mapLastGrazing}: {date(restStatus.lastGrazingEndedAt, locale) ?? labels.noDate}</p> : null}

      <details className="group mt-3 rounded-xl border border-white/10 bg-white/[0.045]">
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 px-3 text-xs font-bold text-white outline-none marker:hidden focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
          <span>{labels.mapMoreInfo}</span>
          <ChevronDown className="h-4 w-4 text-primary transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="grid gap-2 border-t border-white/10 px-3 pb-3 pt-3 text-xs text-white/70 sm:grid-cols-2">
          <Detail label={labels.source} value={sourceLabel(pasture, labels)} />
          <Detail label={labels.fencingStatus} value={pasture.fencingStatus ? labels.fencingLabels[pasture.fencingStatus] : labels.fencingLabels.unknown} />
          <Detail label={labels.location} value={location || labels.location} />
          {pasture.cadastralReference ? <Detail label={labels.cadastreReference} value={pasture.cadastralReference} /> : null}
          {pasture.polygon || pasture.parcel ? <Detail label={`${labels.polygon} · ${labels.parcel}`} value={`${pasture.polygon ?? '-'} · ${pasture.parcel ?? '-'}`} /> : null}
          {coordinates ? <Detail label={`${labels.latitude} · ${labels.longitude}`} value={`${coordinates.lat.toFixed(6)} · ${coordinates.lng.toFixed(6)}`} /> : null}
          {pasture.accessNotes ? <Detail icon={<Navigation className="h-3.5 w-3.5" />} label={labels.accessNotes} value={pasture.accessNotes} /> : null}
          {pasture.waterNotes ? <Detail icon={<Waves className="h-3.5 w-3.5" />} label={labels.waterNotes} value={pasture.waterNotes} /> : null}
          {pasture.notes ? <Detail icon={<Fence className="h-3.5 w-3.5" />} label={labels.notes} value={pasture.notes} /> : null}
          {pasture.lastReviewedAt ? <Detail label={labels.lastReviewedAt} value={date(pasture.lastReviewedAt, locale) ?? labels.noDate} /> : null}
          {weather?.sourceName ? <Detail label={labels.weatherSource} value={weather.sourceName} /> : null}
          {weather?.distanceKm != null ? <Detail label={labels.weatherDistance} value={`${weather.distanceKm} km`} /> : null}
          {weather?.latest ? <Detail label={labels.weatherLastRain} value={weather.latest.precipitationMm == null ? labels.weatherNoValue : `${weather.latest.precipitationMm.toFixed(1)} mm`} /> : null}
        </div>
      </details>

      <details className="group mt-3 overflow-hidden rounded-xl border border-white/10 bg-white/[0.045]" aria-labelledby={`pasture-map-zones-${pasture.id}`}>
        <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-primary">{labels.zonesTitle}</span>
            <span id={`pasture-map-zones-${pasture.id}`} className="mt-1 block text-sm font-extrabold text-white">{labels.zonesTitle}</span>
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-primary transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="border-t border-white/10 p-3">
          <p className="text-xs leading-5 text-white/65">{labels.zonesDescription}</p>
          {canEdit && coordinates && onAddZone ? <button type="button" onClick={onAddZone} className="mt-3 inline-flex min-h-10 items-center rounded-full bg-primary px-3 text-xs font-bold text-primary-foreground transition hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary">{labels.zoneAdd}</button> : null}
          <div className="mt-3"><PastureZoneList zones={zones} locale={locale} farmId={pasture.farmId} pastureId={pasture.id} labels={labels} canEdit={canEdit} onEdit={(nextZone) => { setEditingZone(nextZone); setZoneEditorOpen(true); }} /></div>
          {canEdit && coordinates && zoneEditorOpen ? <div className="mt-3"><PastureZoneEditor key={`map-zone-editor-${editingZone?.id ?? 'new'}`} pasture={pasture} coordinates={coordinates} labels={labels} locale={locale} farmId={pasture.farmId} editingZone={editingZone} onClose={() => { setZoneEditorOpen(false); setEditingZone(null); }} /></div> : null}
        </div>
      </details>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {canEdit ? <>
          <DrawerAction icon={<Fence className="h-4 w-4" />} label={locale === 'gl' ? 'Editar superficie e límites' : 'Editar superficie y límites'} onClick={() => onEditSurface?.()} />
          <DrawerAction icon={<MoveRight className="h-4 w-4" />} label={labels.mapMoveLot} onClick={() => openAction('occupation')} primary />
          <DrawerAction icon={<ClipboardPenLine className="h-4 w-4" />} label={labels.activityControlAction} onClick={() => openAction('activity')} />
          <DrawerAction icon={<Scissors className="h-4 w-4" />} label={labels.mapRegisterMowing} onClick={() => openAction('mowing')} />
        </> : null}
        {coordinates ? <>
          <a href={osmMapUrl(coordinates.lat, coordinates.lng)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/20 px-3 text-xs font-bold text-white transition hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-primary">{labels.openMap}<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /></a>
          <a href={directionsUrl(coordinates.lat, coordinates.lng)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/20 px-3 text-xs font-bold text-white transition hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-primary">{labels.directions}<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /></a>
        </> : null}
      </div>

      <PastureActivityTimeline pastureId={pasture.id} farmId={pasture.farmId} locale={locale} entries={activities} labels={labels} canEdit={canEdit} variant="map-drawer" showRegisterAction={false} collapsible />

      {canDelete ? <button type="button" onClick={() => setDeleteOpen(true)} className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-danger/35 px-3 text-xs font-bold text-danger transition hover:bg-danger-muted focus:outline-none focus:ring-2 focus:ring-danger"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />{labels.mapDeletePasture}</button> : null}

      {deleteOpen ? <ModalDialog labelledBy={`delete-pasture-title-${pasture.id}`} onClose={() => setDeleteOpen(false)} portalContainer={portalContainer} panelClassName="max-w-md p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-danger-muted text-danger"><Trash2 className="h-5 w-5" aria-hidden="true" /></span>
          <div>
            <h3 id={`delete-pasture-title-${pasture.id}`} className="text-lg font-bold text-foreground">{labels.mapDeletePasture}</h3>
            <p className="mt-1 text-sm font-semibold text-foreground">{pasture.name}</p>
          </div>
        </div>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">{labels.mapDeletePastureConfirm}</p>
        <form action={deletePastureAction} className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="farmId" value={pasture.farmId} />
          <input type="hidden" name="pastureId" value={pasture.id} />
          <button type="button" onClick={() => setDeleteOpen(false)} className="h-10 rounded-full border border-border px-4 text-sm font-semibold text-foreground">{labels.cancel}</button>
          <DeletePastureConfirmButton label={labels.mapDeletePasture} />
        </form>
      </ModalDialog> : null}
    </motion.aside>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.07] px-3 py-2"><dt className="truncate text-[10px] font-bold uppercase tracking-[0.1em] text-white/55">{label}</dt><dd className="mt-1 truncate text-xs font-bold text-white">{value}</dd></div>;
}

function PastureStatusQuickActions({ farmId, locale, pastureId, selectedStatus, currentLabel, labels }: { farmId: string; locale: Locale; pastureId: string; selectedStatus: PastureQuickStatus | null; currentLabel: string; labels: PastureLabels }) {
  return <form action={updatePastureStatusAction} className="mt-3 rounded-xl border border-white/10 bg-white/[0.045] p-2.5">
    <input type="hidden" name="locale" value={locale} />
    <input type="hidden" name="farmId" value={farmId} />
    <input type="hidden" name="pastureId" value={pastureId} />
    <fieldset>
      <legend className="flex items-center justify-between gap-2 px-1">
        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/55">{labels.pastureStatus}</span>
        <span className="text-[10px] font-bold text-white/65">{currentLabel}</span>
      </legend>
      <div className="mt-2 grid grid-cols-3 gap-1.5" role="group" aria-label={labels.pastureStatus}>
        <QuickStatusButton value="available" label={labels.mapLegendReady} selected={selectedStatus === 'available'} tone="ready" />
        <QuickStatusButton value="resting" label={labels.mapLegendRecovering} selected={selectedStatus === 'resting'} tone="recovering" />
        <QuickStatusButton value="grazing" label={labels.mapLegendOccupied} selected={selectedStatus === 'grazing'} tone="occupied" />
      </div>
    </fieldset>
  </form>;
}

function QuickStatusButton({ value, label, selected, tone }: { value: PastureQuickStatus; label: string; selected: boolean; tone: 'ready' | 'recovering' | 'occupied' }) {
  const { pending } = useFormStatus();
  const toneClass = tone === 'ready'
    ? 'border-primary/35 text-primary'
    : tone === 'recovering'
      ? 'border-[#d69b42]/45 text-[#f2c176]'
      : 'border-danger/40 text-[#f29b94]';
  return <button
    type="submit"
    name="pastureStatus"
    value={value}
    disabled={pending}
    aria-pressed={selected}
    className={`min-h-10 rounded-lg border px-1.5 text-[11px] font-bold transition focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-wait disabled:opacity-55 ${toneClass} ${selected ? 'bg-white/15 ring-1 ring-inset ring-white/35' : 'bg-white/[0.03] hover:bg-white/10'}`}
  >{label}</button>;
}

function Detail({ icon, label, value }: { icon?: ReactNode; label: string; value: string }) {
  return <div className="min-w-0"><dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.08em] text-white/45">{icon}<span className="truncate">{label}</span></dt><dd className="mt-0.5 break-words text-[11px] text-white/80">{value}</dd></div>;
}

function DrawerAction({ icon, label, onClick, primary = false }: { icon: ReactNode; label: string; onClick: () => void; primary?: boolean }) {
  return <button type="button" onClick={onClick} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-3 text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-primary ${primary ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'border border-white/20 text-white hover:bg-white/10'}`}>{icon}{label}</button>;
}

function DeletePastureConfirmButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} aria-busy={pending} className="h-10 rounded-full bg-danger px-4 text-sm font-semibold text-danger-foreground transition hover:bg-danger/90 disabled:opacity-60">{label}</button>;
}
