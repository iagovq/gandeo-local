'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { useState, type FormEvent } from 'react';
import { LoaderCircle, MapPin, RotateCcw, Search, Undo2, X } from 'lucide-react';

import { createPastureAction, updatePastureSurfaceAction } from '@/app/dashboard/actions';
import type { Pasture } from '@/lib/domain/pastures/pasture.types';
import { PastureField, pastureFieldClass, pastureTextareaClass, type PastureLabels } from '@/components/dashboard/PastureFormFields';
import type { GeoJsonPosition } from '@/lib/domain/pastures/pasture-zone.types';
import type { PastureCoordinates } from '@/lib/domain/pastures/pasture-coordinates';
import type { Locale } from '@/lib/i18n/config';

type SearchResult = { displayName: string; latitude: number; longitude: number };

type PastureMapCreatePanelProps = {
  locale: Locale;
  farmId: string;
  labels: PastureLabels;
  points: readonly GeoJsonPosition[];
  coordinates: PastureCoordinates | null;
  areaHectares: number | null;
  editingPasture?: Pasture | null;
  onLocationSelect: (coordinates: PastureCoordinates) => void;
  onUndo: () => void;
  onReset: () => void;
  onCancel: () => void;
};

function boundaryForPoints(points: readonly GeoJsonPosition[]) {
  if (points.length < 3) return { type: 'Polygon', coordinates: [] };
  return { type: 'Polygon', coordinates: [[...points, points[0]]] };
}

export function PastureMapCreatePanel({ locale, farmId, labels, points, coordinates, areaHectares, editingPasture = null, onLocationSelect, onUndo, onReset, onCancel }: PastureMapCreatePanelProps) {
  const [manualArea, setManualArea] = useState<string | null>(null);
  const boundary = points.length >= 3 ? boundaryForPoints(points) : null;
  if (boundary && editingPasture?.boundaryGeojson) boundary.coordinates.push(...editingPasture.boundaryGeojson.coordinates.slice(1));
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();

  async function searchLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = query.trim();
    if (!normalized) return;
    setSearching(true);
    setSearchMessage(null);
    try {
      const response = await fetch(`/api/pastures/geocode?q=${encodeURIComponent(normalized)}`, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('search_failed');
      const payload = await response.json() as { results?: SearchResult[] };
      setResults(payload.results ?? []);
      if ((payload.results ?? []).length === 0) setSearchMessage(labels.mapNewPastureSearchEmpty);
    } catch {
      setResults([]);
      setSearchMessage(labels.mapNewPastureSearchError);
    } finally {
      setSearching(false);
    }
  }

  return (
    <motion.aside data-pasture-map-create-panel role="dialog" aria-labelledby="pasture-map-create-title" initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 24, y: 10, scale: 0.98 }} animate={{ opacity: 1, x: 0, y: 0, scale: 1 }} exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 24, y: 10, scale: 0.98 }} transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }} className="absolute bottom-4 left-4 right-4 z-20 max-h-[calc(100%-8rem)] overflow-y-auto rounded-2xl border border-white/35 bg-[#102017]/96 p-4 text-white shadow-2xl backdrop-blur-xl sm:left-auto sm:max-w-[28rem]">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">{labels.mapEyebrow}</p>
          <h3 id="pasture-map-create-title" className="mt-1 text-lg font-extrabold">{editingPasture ? (locale === 'gl' ? 'Editar superficie e límites' : 'Editar superficie y límites') : labels.mapNewPastureTitle}</h3>
          <p className="mt-1 text-xs leading-5 text-white/70">{labels.mapNewPastureHint}</p>
        </div>
        <button type="button" onClick={onCancel} aria-label={labels.close} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-primary"><X className="h-4 w-4" aria-hidden="true" /></button>
      </header>

      <form onSubmit={searchLocation} className="mt-4 flex gap-2" aria-busy={searching}>
        <label className="sr-only" htmlFor="pasture-map-search">{labels.mapNewPastureSearch}</label>
        <input id="pasture-map-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={labels.mapNewPastureSearchPlaceholder} className="h-10 min-w-0 flex-1 rounded-xl border border-white/20 bg-white/10 px-3 text-sm text-white outline-none placeholder:text-white/45 focus:border-primary focus:ring-2 focus:ring-primary/30" />
        <button type="submit" disabled={searching || !query.trim()} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-bold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"><Search className="h-3.5 w-3.5" aria-hidden="true" />{searching ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-label={labels.mapNewPastureSearching} /> : labels.mapNewPastureSearch}</button>
      </form>
      {searchMessage ? <p role="status" className="mt-2 text-xs text-amber-200">{searchMessage}</p> : null}
      {results.length > 0 ? <div className="mt-2 grid gap-1.5" role="listbox" aria-label={labels.mapNewPastureSearchResults}>{results.map((result) => <button key={`${result.latitude}-${result.longitude}`} type="button" role="option" aria-selected="false" onClick={() => { onLocationSelect({ lat: result.latitude, lng: result.longitude }); setResults([]); setQuery(result.displayName); }} className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-left text-xs text-white transition hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-primary"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" /><span>{result.displayName}</span></button>)}</div> : null}

      <div className="mt-4 rounded-xl border border-white/15 bg-white/[0.06] p-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-bold text-white">{labels.mapNewPasturePoints}: {points.length}</p>
          <div className="flex gap-1.5">
            <button type="button" onClick={onUndo} disabled={points.length === 0} className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/15 px-2 text-[11px] font-bold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"><Undo2 className="h-3 w-3 text-primary" aria-hidden="true" />{labels.mapNewPastureUndo}</button>
            <button type="button" onClick={onReset} disabled={points.length === 0} className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/15 px-2 text-[11px] font-bold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"><RotateCcw className="h-3 w-3 text-primary" aria-hidden="true" />{labels.mapNewPastureReset}</button>
          </div>
        </div>
        <p className="mt-1 text-[11px] leading-4 text-white/60">{points.length < 3 ? labels.mapNewPastureDrawingHint : labels.mapNewPastureReadyHint}</p>
      </div>

      <form action={editingPasture ? updatePastureSurfaceAction : createPastureAction} className="mt-4 grid gap-3 sm:grid-cols-2">
        {editingPasture ? <input type="hidden" name="pastureId" value={editingPasture.id} /> : null}
        <input type="hidden" name="automaticArea" value={String(manualArea === null)} />
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="farmId" value={farmId} />
        <input type="hidden" name="source" value="manual" />
        <input type="hidden" name="boundaryGeojson" value={boundary ? JSON.stringify(boundary) : ''} readOnly />
        <PastureField label={labels.name}><input required name="name" defaultValue={editingPasture?.name ?? ''} readOnly={Boolean(editingPasture)} className={`${pastureFieldClass} border-white/15 bg-white/[0.08]`} /></PastureField>
        <PastureField label={labels.area}><input name="areaHectares" inputMode="decimal" required value={manualArea ?? (areaHectares == null ? editingPasture?.areaHectares ?? '' : areaHectares.toFixed(4))} onChange={(event) => setManualArea(event.target.value)} className={`${pastureFieldClass} border-white/15 bg-white/[0.08]`} /><span className="mt-1 block text-[10px] leading-4 text-white/55">{labels.mapNewPastureAreaHint}</span>{manualArea !== null && areaHectares != null ? <button type="button" onClick={() => setManualArea(null)} className="mt-1 text-xs text-primary underline">{locale === 'gl' ? 'Usar superficie calculada' : 'Usar superficie calculada'} ({areaHectares.toFixed(4)} ha)</button> : null}</PastureField>
        <PastureField label={labels.latitude}><input key={`coordinates-${coordinates?.lat ?? ''}-${coordinates?.lng ?? ''}`} readOnly={Boolean(editingPasture)} required name="centroidLat" inputMode="decimal" defaultValue={coordinates?.lat ?? ''} className={`${pastureFieldClass} border-white/15 bg-white/[0.08]`} /></PastureField>
        <PastureField label={labels.longitude}><input key={`coordinates-${coordinates?.lat ?? ''}-${coordinates?.lng ?? ''}`} readOnly={Boolean(editingPasture)} required name="centroidLng" inputMode="decimal" defaultValue={coordinates?.lng ?? ''} className={`${pastureFieldClass} border-white/15 bg-white/[0.08]`} /></PastureField>
        {!editingPasture ? <PastureField label={labels.notes} wide><textarea name="notes" rows={2} className={`${pastureTextareaClass} border-white/15 bg-white/[0.08]`} /></PastureField> : null}
        <div className="flex flex-wrap gap-2 border-t border-white/15 pt-3 sm:col-span-2">
          <button type="submit" disabled={(points.length < 3 && (!editingPasture || points.length > 0 || Boolean(editingPasture.boundaryGeojson))) || !coordinates} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">{editingPasture ? (locale === 'gl' ? 'Gardar cambios' : 'Guardar cambios') : labels.mapNewPastureSave}</button>
          <button type="button" onClick={onCancel} className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/20 px-4 text-sm font-bold text-white transition hover:bg-white/10">{labels.cancel}</button>
        </div>
      </form>
    </motion.aside>
  );
}
