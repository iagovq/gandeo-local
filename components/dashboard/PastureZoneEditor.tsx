'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, CircleDashed, Columns3, Fence, RotateCcw, Undo2, X } from 'lucide-react';

import { createPastureZoneAction, createPastureZonesAction, updatePastureZoneAction } from '@/app/dashboard/actions';
import type { PastureLabels } from '@/components/dashboard/PastureFormFields';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { Locale } from '@/lib/i18n/config';
import type { PastureCoordinates } from '@/lib/domain/pastures/pasture-coordinates';
import { mapBoundsForCoordinates, paddedMapBounds, OPENSTREETMAP_RASTER_STYLE, PNOA_WMS_TILE_URL } from '@/lib/domain/pastures/pasture-map';
import { splitPolygonByFence, splitPolygonIntoStrips, validatePastureZonePolygon } from '@/lib/domain/pastures/pasture-zone-geometry';
import type { Pasture } from '@/lib/domain/pastures/pasture.types';
import type { GeoJsonPosition, PastureZone, PastureZonePolygon } from '@/lib/domain/pastures/pasture-zone.types';

type PastureZoneEditorProps = {
  pasture: Pasture;
  coordinates: PastureCoordinates;
  labels: PastureLabels;
  locale: Locale;
  farmId: string;
  editingZone: PastureZone | null;
  onClose: () => void;
};

type ZonePoint = GeoJsonPosition;
type EditorMode = 'free' | 'guided' | 'fence';
type SplitOrientation = 'horizontal' | 'vertical' | 'longest';
type ProjectedPreview = { points: string; fence: string; proposals: string[] };

function toPoints(zone: PastureZone | null): ZonePoint[] {
  const ring = zone?.boundaryGeojson.coordinates[0] ?? [];
  return ring.slice(0, -1).map(([lng, lat]) => [lng, lat]);
}

function previewPolygon(points: readonly ZonePoint[]): PastureZonePolygon | null {
  if (points.length < 3) return null;
  return { type: 'Polygon', coordinates: [[...points, points[0]]] };
}

function previewData(points: readonly ZonePoint[], proposals: readonly PastureZonePolygon[], fencePoints: readonly ZonePoint[]) {
  const features: Array<{ type: 'Feature'; properties: Record<string, unknown>; geometry: unknown }> = points.map((point, index) => ({
    type: 'Feature',
    properties: { kind: 'point', index: index + 1, color: '#f6c95c' },
    geometry: { type: 'Point', coordinates: point },
  }));
  features.push(...fencePoints.map((point, index) => ({
    type: 'Feature' as const,
    properties: { kind: 'fence-point', index: index + 1, color: '#f6d36c' },
    geometry: { type: 'Point', coordinates: point },
  })));
  features.push(...proposals.map((polygon, index) => ({
    type: 'Feature' as const,
    properties: { kind: 'proposal', index, color: index % 2 === 0 ? '#55d98a' : '#d8b154' },
    geometry: polygon,
  })));
  const closed = points.length >= 3 ? [...points, points[0]] : points;
  if (closed.length === 2) features.push({ type: 'Feature', properties: { kind: 'line' }, geometry: { type: 'LineString', coordinates: closed } });
  if (closed.length >= 3) features.push({ type: 'Feature', properties: { kind: 'free', color: '#55d98a' }, geometry: { type: 'Polygon', coordinates: [closed] } });
  if (fencePoints.length === 2) features.push({ type: 'Feature', properties: { kind: 'fence' }, geometry: { type: 'LineString', coordinates: fencePoints } });
  return { type: 'FeatureCollection', features };
}

function editorBounds(boundary: PastureZonePolygon | null) {
  const positions = boundary?.coordinates.flatMap((ring) => ring.slice(0, -1)) ?? [];
  const rawBounds = mapBoundsForCoordinates(positions.map(([lng, lat]) => ({ lng, lat })));
  return rawBounds ? paddedMapBounds(rawBounds, 0.08, 0.0015) : null;
}

function projectedPath(map: import('maplibre-gl').Map, positions: readonly ZonePoint[]) {
  return positions.map(([lng, lat]) => {
    const point = map.project([lng, lat]);
    return `${point.x},${point.y}`;
  }).join(' ');
}

function areaPreview(points: readonly ZonePoint[], parcelBoundary: PastureZonePolygon | null) {
  const polygon = previewPolygon(points);
  if (!polygon) return null;
  try {
    return validatePastureZonePolygon(polygon, parcelBoundary).areaHa;
  } catch {
    return null;
  }
}

function formatArea(value: number | null, locale: Locale) {
  return value == null ? '—' : `${new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { maximumFractionDigits: 4 }).format(value)} ha`;
}

export function PastureZoneEditor({ pasture, coordinates, labels, locale, farmId, editingZone, onClose }: PastureZoneEditorProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('maplibre-gl').Map | null>(null);
  const pointsRef = useRef<ZonePoint[]>([]);
  const modeRef = useRef<EditorMode>('free');
  const fencePointsRef = useRef<ZonePoint[]>([]);
  const proposalsRef = useRef<PastureZonePolygon[]>([]);
  const [points, setPoints] = useState<ZonePoint[]>(() => toPoints(editingZone));
  const [mode, setMode] = useState<EditorMode>('free');
  const [fencePoints, setFencePoints] = useState<ZonePoint[]>([]);
  const [proposals, setProposals] = useState<PastureZonePolygon[]>([]);
  const [proposalNames, setProposalNames] = useState<string[]>([]);
  const [proposalKind, setProposalKind] = useState<'grazing' | 'regeneration' | 'reserve' | 'other'>('grazing');
  const [guidedCount, setGuidedCount] = useState('2');
  const [orientation, setOrientation] = useState<SplitOrientation>('longest');
  const [drawing, setDrawing] = useState(true);
  const [formError, setFormError] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapViewportRevision, setMapViewportRevision] = useState(0);
  const [projectedPreview, setProjectedPreview] = useState<ProjectedPreview>({ points: '', fence: '', proposals: [] });
  const boundary = pasture.boundaryGeojson;
  const area = useMemo(() => areaPreview(points, boundary), [boundary, points]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) {
      setProjectedPreview({ points: '', fence: '', proposals: [] });
      return;
    }
    setProjectedPreview({
      points: projectedPath(map, points),
      fence: projectedPath(map, fencePoints),
      proposals: proposals.map((proposal) => projectedPath(map, proposal.coordinates[0].slice(0, -1))),
    });
  }, [fencePoints, mapReady, mapViewportRevision, points, proposals]);
  const batchMode = !editingZone && proposals.length >= 2;
  const action = editingZone ? updatePastureZoneAction : createPastureZoneAction;

  function setEditorMode(nextMode: EditorMode) {
    setMode(nextMode);
    modeRef.current = nextMode;
    setFormError(false);
    if (nextMode !== 'fence') {
      setFencePoints([]);
      fencePointsRef.current = [];
    }
    if (nextMode !== 'guided') {
      setProposals([]);
      setProposalNames([]);
      setProposalKind('grazing');
      proposalsRef.current = [];
    }
  }

  const applyProposals = useCallback((next: PastureZonePolygon[]) => {
    proposalsRef.current = next;
    setProposals(next);
    setProposalNames(next.map((_, index) => `${labels.zoneGeneratedName} ${index + 1}`));
    setPoints([]);
    pointsRef.current = [];
    setFormError(false);
  }, [labels.zoneGeneratedName]);

  function generateGuidedSplit() {
    if (!boundary) return;
    setEditorMode('guided');
    applyProposals(splitPolygonIntoStrips(boundary, Number(guidedCount), orientation));
  }

  function generateOneHectareSplit() {
    if (!boundary) return;
    const hectares = Number(pasture.areaHectares);
    const count = Number.isFinite(hectares) && hectares > 0 ? Math.max(2, Math.min(12, Math.round(hectares))) : 2;
    setEditorMode('guided');
    setGuidedCount(String(count));
    applyProposals(splitPolygonIntoStrips(boundary, count, orientation));
  }

  useEffect(() => {
    pointsRef.current = points;
    const source = mapRef.current?.getSource('zone-preview') as { setData?: (data: unknown) => void } | undefined;
    source?.setData?.(previewData(points, proposalsRef.current, fencePointsRef.current));
  }, [points]);

  useEffect(() => {
    proposalsRef.current = proposals;
    const source = mapRef.current?.getSource('zone-preview') as { setData?: (data: unknown) => void } | undefined;
    source?.setData?.(previewData(pointsRef.current, proposals, fencePointsRef.current));
  }, [proposals]);

  useEffect(() => {
    fencePointsRef.current = fencePoints;
    const source = mapRef.current?.getSource('zone-preview') as { setData?: (data: unknown) => void } | undefined;
    source?.setData?.(previewData(pointsRef.current, proposalsRef.current, fencePoints));
  }, [fencePoints]);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    let disposed = false;
    let map: import('maplibre-gl').Map | null = null;

    void import('maplibre-gl').then((maplibregl) => {
      if (disposed || !mapContainerRef.current) return;
      map = new maplibregl.Map({ container: mapContainerRef.current, style: OPENSTREETMAP_RASTER_STYLE, center: [coordinates.lng, coordinates.lat], zoom: 16, attributionControl: { compact: true } });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.once('load', () => {
        if (disposed || !map) return;
        map.addSource('pnoa-orthophoto', { type: 'raster', tiles: [PNOA_WMS_TILE_URL], tileSize: 256, attribution: '© Instituto Geográfico Nacional · PNOA' });
        map.addLayer({ id: 'pnoa-orthophoto', type: 'raster', source: 'pnoa-orthophoto', paint: { 'raster-opacity': 0.98 } });
        map.addSource('zone-preview', { type: 'geojson', data: previewData(pointsRef.current, proposalsRef.current, fencePointsRef.current) as never });
        map.addLayer({ id: 'zone-preview-fill', type: 'fill', source: 'zone-preview', filter: ['any', ['==', ['get', 'kind'], 'proposal'], ['==', ['get', 'kind'], 'free']], paint: { 'fill-color': ['coalesce', ['get', 'color'], '#55d98a'], 'fill-opacity': ['match', ['get', 'kind'], 'proposal', 0.36, 0.22] } });
        map.addLayer({ id: 'zone-preview-line', type: 'line', source: 'zone-preview', filter: ['any', ['==', ['get', 'kind'], 'proposal'], ['==', ['get', 'kind'], 'free'], ['==', ['get', 'kind'], 'line'], ['==', ['get', 'kind'], 'fence']], paint: { 'line-color': ['match', ['get', 'kind'], 'fence', '#f6d36c', 'line', '#f6c95c', '#f8fff4'], 'line-width': ['match', ['get', 'kind'], 'fence', 4, 'line', 3.5, 3], 'line-dasharray': ['match', ['get', 'kind'], 'fence', ['literal', [1.1, 1.1]], ['literal', [1.5, 1.2]]] } });
        map.addLayer({ id: 'zone-preview-points', type: 'circle', source: 'zone-preview', filter: ['any', ['==', ['get', 'kind'], 'point'], ['==', ['get', 'kind'], 'fence-point']], paint: { 'circle-radius': ['match', ['get', 'kind'], 'fence-point', 9, 10], 'circle-color': ['coalesce', ['get', 'color'], '#f6c95c'], 'circle-stroke-color': '#102017', 'circle-stroke-width': 3, 'circle-opacity': 0.98 } });
        map.addLayer({ id: 'zone-preview-point-labels', type: 'symbol', source: 'zone-preview', filter: ['any', ['==', ['get', 'kind'], 'point'], ['==', ['get', 'kind'], 'fence-point']], layout: { 'text-field': ['to-string', ['get', 'index']], 'text-size': 11, 'text-font': ['Open Sans Bold'], 'text-allow-overlap': true }, paint: { 'text-color': '#102017', 'text-halo-color': '#fff8dc', 'text-halo-width': 0.8 } });
        map.addSource('parcel-boundary', { type: 'geojson', data: boundary ? { type: 'Feature', properties: {}, geometry: boundary } as never : { type: 'FeatureCollection', features: [] } as never });
        map.addLayer({ id: 'parcel-boundary-line', type: 'line', source: 'parcel-boundary', paint: { 'line-color': '#fff8dc', 'line-width': 3, 'line-dasharray': [2, 1.5], 'line-opacity': 0.95 } });
        const bounds = editorBounds(boundary);
        if (bounds) map.fitBounds([[bounds.minLng, bounds.minLat], [bounds.maxLng, bounds.maxLat]], { padding: 34, maxZoom: 17, duration: 0 });
        setMapReady(true);
      });
    });

    return () => {
      disposed = true;
      mapRef.current = null;
      setMapReady(false);
      map?.remove();
    };
  }, [boundary, coordinates.lat, coordinates.lng, pasture.name]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !drawing) return;
    const handleClick = (event: import('maplibre-gl').MapMouseEvent) => {
      const nextPoint: ZonePoint = [event.lngLat.lng, event.lngLat.lat];
      if (modeRef.current === 'fence') {
        const nextFencePoints = fencePointsRef.current.length >= 2 ? [nextPoint] : [...fencePointsRef.current, nextPoint];
        fencePointsRef.current = nextFencePoints;
        setFencePoints(nextFencePoints);
        if (nextFencePoints.length === 2 && boundary) applyProposals(splitPolygonByFence(boundary, nextFencePoints[0], nextFencePoints[1]));
        setFormError(false);
        return;
      }
      if (modeRef.current !== 'free') return;
      const next = [...pointsRef.current, nextPoint];
      pointsRef.current = next;
      setPoints(next);
      setFormError(false);
    };
    map.getCanvas().style.cursor = mode === 'free' || mode === 'fence' ? 'crosshair' : '';
    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
      map.getCanvas().style.cursor = '';
    };
  }, [applyProposals, boundary, drawing, mapReady, mode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    let frame: number | null = null;
    const refreshOverlay = () => {
      if (frame !== null) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        setMapViewportRevision((revision) => revision + 1);
      });
    };
    map.on('move', refreshOverlay);
    map.on('resize', refreshOverlay);
    map.on('rotate', refreshOverlay);
    map.on('pitch', refreshOverlay);
    refreshOverlay();
    return () => {
      map.off('move', refreshOverlay);
      map.off('resize', refreshOverlay);
      map.off('rotate', refreshOverlay);
      map.off('pitch', refreshOverlay);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, [mapReady]);

  function resetDrawing() {
    setPoints([]);
    pointsRef.current = [];
    setFencePoints([]);
    fencePointsRef.current = [];
    setProposals([]);
    proposalsRef.current = [];
    setProposalNames([]);
    setEditorMode('free');
    setDrawing(true);
    setFormError(false);
  }

  function undoPoint() {
    if (mode === 'fence') {
      const next = fencePoints.slice(0, -1);
      setFencePoints(next);
      fencePointsRef.current = next;
      setProposals([]);
      proposalsRef.current = [];
      setProposalNames([]);
      return;
    }
    const next = points.slice(0, -1);
    setPoints(next);
    pointsRef.current = next;
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (batchMode ? proposals.length < 2 : points.length < 3) {
      event.preventDefault();
      setFormError(true);
    }
  }

  const nameValues = proposalNames.length === proposals.length ? proposalNames : proposals.map((_, index) => `${labels.zoneGeneratedName} ${index + 1}`);
  const proposedArea = proposals.reduce((sum, proposal) => sum + (areaPreview(proposal.coordinates[0].slice(0, -1), boundary) ?? 0), 0);

  return (
    <section className="overflow-hidden rounded-2xl border border-primary/25 bg-primary/[0.04]" aria-labelledby="pasture-zone-editor-title">
      <div className="border-b border-border p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">{labels.zonesTitle}</p>
            <h4 id="pasture-zone-editor-title" className="mt-1 text-base font-bold text-foreground">{editingZone ? labels.zoneEdit : labels.zoneStart}</h4>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">{labels.zonePointHint}</p>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-bold text-muted-foreground transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"><X className="h-3.5 w-3.5" aria-hidden="true" />{labels.zoneCancel}</button>
        </div>
      </div>

      {!editingZone ? <div className="grid gap-3 border-b border-border p-4 md:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex flex-wrap gap-2" role="group" aria-label={labels.zoneCreationMode}>
          <ModeButton active={mode === 'free'} icon={<Fence className="h-4 w-4" />} label={labels.zoneModeFree} onClick={() => setEditorMode('free')} />
          <ModeButton active={mode === 'guided'} icon={<Columns3 className="h-4 w-4" />} label={labels.zoneModeGuided} onClick={() => setEditorMode('guided')} disabled={!boundary} />
          <ModeButton active={mode === 'fence'} icon={<Fence className="h-4 w-4" />} label={labels.zoneModeFence} onClick={() => setEditorMode('fence')} disabled={!boundary} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mode === 'guided' ? <>
            <label className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground"><span>{labels.zoneSplitCount}</span><SearchableSelect value={guidedCount} onValueChange={setGuidedCount} className="h-8 min-w-10 border-0 bg-transparent p-0 font-bold outline-none"><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="6">6</option></SearchableSelect></label>
            <label className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground"><span>{labels.zoneOrientation}</span><SearchableSelect value={orientation} onValueChange={(value) => setOrientation(value as SplitOrientation)} className="h-8 min-w-28 border-0 bg-transparent p-0 font-bold outline-none"><option value="longest">{labels.zoneOrientationLongest}</option><option value="horizontal">{labels.zoneOrientationHorizontal}</option><option value="vertical">{labels.zoneOrientationVertical}</option></SearchableSelect></label>
            <button type="button" onClick={generateGuidedSplit} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-primary px-4 text-xs font-bold text-primary-foreground transition hover:bg-primary/90"><Columns3 className="h-4 w-4" aria-hidden="true" />{labels.zoneGenerate}</button>
            <button type="button" onClick={generateOneHectareSplit} className="inline-flex min-h-10 items-center rounded-full border border-primary/40 px-3 text-xs font-bold text-primary transition hover:bg-primary/10">{labels.zoneSplitOneHa}</button>
          </> : null}
          {mode === 'fence' ? <p className="text-xs leading-5 text-muted-foreground">{labels.zoneFenceHint}</p> : null}
        </div>
        {!boundary ? <p className="text-xs leading-5 text-amber-700 md:col-span-2">{labels.zoneAssistedNoBoundary}</p> : null}
      </div> : null}

      <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(18rem,0.75fr)]">
        <div className="relative overflow-hidden rounded-2xl border border-border bg-[#d9e4db]">
          <div ref={mapContainerRef} className="h-[18rem] w-full sm:h-[24rem]" aria-label={`${pasture.name} · ${labels.mapTitle}`} />
          <svg data-pasture-zone-preview-overlay aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] h-full w-full" width="100%" height="100%">
            {projectedPreview.proposals.map((proposal, index) => <polygon key={`preview-proposal-${index}`} points={proposal} fill={index % 2 === 0 ? '#55d98a' : '#d8b154'} fillOpacity="0.42" stroke="#f8fff4" strokeWidth="3" strokeLinejoin="round" />)}
            {points.length >= 3 ? <polygon points={`${projectedPreview.points} ${projectedPreview.points.split(' ')[0] ?? ''}`} fill="#55d98a" fillOpacity="0.4" stroke="#f8fff4" strokeWidth="4" strokeLinejoin="round" /> : null}
            {points.length >= 2 ? <polyline points={projectedPreview.points} fill="none" stroke="#f6c95c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /> : null}
            {fencePoints.length >= 2 ? <polyline points={projectedPreview.fence} fill="none" stroke="#f6d36c" strokeWidth="5" strokeLinecap="round" strokeDasharray="10 8" /> : null}
            {points.map((_, index) => {
              const point = projectedPreview.points.split(' ')[index]?.split(',').map(Number);
              if (!point || point.length !== 2 || point.some((value) => !Number.isFinite(value))) return null;
              return <g key={`preview-point-${index}`}>
                <circle cx={point[0]} cy={point[1]} r="13" fill="#f6c95c" stroke="#102017" strokeWidth="4" />
                <text x={point[0]} y={point[1]} fill="#102017" fontSize="11" fontWeight="800" textAnchor="middle" dominantBaseline="central">{index + 1}</text>
              </g>;
            })}
            {fencePoints.map((_, index) => {
              const point = projectedPreview.fence.split(' ')[index]?.split(',').map(Number);
              if (!point || point.length !== 2 || point.some((value) => !Number.isFinite(value))) return null;
              return <g key={`preview-fence-point-${index}`}>
                <circle cx={point[0]} cy={point[1]} r="12" fill="#f6d36c" stroke="#102017" strokeWidth="4" />
                <text x={point[0]} y={point[1]} fill="#102017" fontSize="11" fontWeight="800" textAnchor="middle" dominantBaseline="central">{index + 1}</text>
              </g>;
            })}
          </svg>
          <div className="pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-2 rounded-full border border-white/20 bg-[#102017]/90 px-3 py-2 text-xs font-bold text-white shadow-lg"><CircleDashed className="h-4 w-4 text-primary" aria-hidden="true" />{batchMode ? `${proposals.length} ${labels.zoneGenerated}` : `${points.length} ${labels.zonePoints}`}</div>
          <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap gap-2">
            <button type="button" onClick={undoPoint} disabled={mode === 'guided' || (mode === 'fence' ? fencePoints.length === 0 : points.length === 0)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/20 bg-[#102017]/90 px-3 text-xs font-bold text-white shadow-lg transition hover:bg-[#193324] disabled:cursor-not-allowed disabled:opacity-40"><Undo2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />{labels.zoneUndo}</button>
            <button type="button" onClick={resetDrawing} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/20 bg-[#102017]/90 px-3 text-xs font-bold text-white shadow-lg transition hover:bg-[#193324]"><RotateCcw className="h-3.5 w-3.5 text-primary" aria-hidden="true" />{labels.zoneReset}</button>
          </div>
        </div>

        <form action={batchMode ? createPastureZonesAction : action} onSubmit={handleSubmit} className="grid content-start gap-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="farmId" value={farmId} />
          <input type="hidden" name="pastureId" value={pasture.id} />
          {editingZone ? <input type="hidden" name="zoneId" value={editingZone.id} /> : null}
          <input type="hidden" name="boundaryGeojson" value={JSON.stringify(previewPolygon(points) ?? { type: 'Polygon', coordinates: [] })} readOnly />
          {batchMode ? <>
            <input type="hidden" name="boundariesGeojson" value={JSON.stringify(proposals)} readOnly />
            <input type="hidden" name="zoneNames" value={JSON.stringify(nameValues)} readOnly />
            <input type="hidden" name="kind" value={proposalKind} />
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs leading-5 text-muted-foreground">{labels.zoneBatchHint}</div>
            <label className="grid gap-1.5 text-xs font-bold text-foreground"><span>{labels.zoneKind}</span><SearchableSelect value={proposalKind} onValueChange={(value) => setProposalKind(value as 'grazing' | 'regeneration' | 'reserve' | 'other')} className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-normal"><option value="grazing">{labels.zoneGrazing}</option><option value="regeneration">{labels.zoneRegeneration}</option><option value="reserve">{labels.zoneReserve}</option><option value="other">{labels.zoneOther}</option></SearchableSelect></label>
            <div className="grid gap-2">
              {nameValues.map((name, index) => <label key={`proposal-${index}`} className="grid gap-1 text-xs font-bold text-foreground"><span>{labels.zoneName} {index + 1}</span><input value={name} onChange={(event) => setProposalNames((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" /></label>)}
            </div>
          </> : <>
            <label className="grid gap-1.5 text-xs font-bold text-foreground"><span>{labels.zoneName}</span><input required name="name" defaultValue={editingZone?.name ?? ''} placeholder={labels.zoneNamePlaceholder} className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-normal outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/30" /></label>
            <label className="grid gap-1.5 text-xs font-bold text-foreground"><span>{labels.zoneKind}</span><SearchableSelect name="kind" defaultValue={editingZone?.kind ?? 'grazing'} preserveRoundedCorners className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-normal outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"><option value="grazing">{labels.zoneGrazing}</option><option value="regeneration">{labels.zoneRegeneration}</option><option value="reserve">{labels.zoneReserve}</option><option value="other">{labels.zoneOther}</option></SearchableSelect></label>
            <label className="grid gap-1.5 text-xs font-bold text-foreground"><span>{labels.zoneNotes}</span><textarea name="notes" defaultValue={editingZone?.notes ?? ''} rows={4} className="resize-y rounded-xl border border-border bg-background px-3 py-3 text-sm font-normal outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/30" /></label>
          </>}
          <div className="rounded-xl border border-border bg-background px-3 py-2.5"><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{labels.zoneArea}</p><p className="mt-1 text-lg font-extrabold text-foreground">{formatArea(batchMode ? proposedArea : area, locale)}</p></div>
          {!boundary ? <p className="rounded-xl border border-amber-300/20 bg-amber-300/10 p-3 text-xs leading-5 text-amber-700">{labels.zoneNoBoundaryNote}</p> : null}
          {formError ? <p className="rounded-xl border border-danger/30 bg-danger-muted p-3 text-xs font-semibold text-danger">{batchMode ? labels.zoneBatchMinimum : labels.zoneMinimumPoints}</p> : null}
          <button type="submit" disabled={batchMode ? proposals.length < 2 : points.length < 3} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"><Check className="h-4 w-4" aria-hidden="true" />{batchMode ? labels.zoneSaveGenerated : labels.zoneSave}</button>
        </form>
      </div>
    </section>
  );
}

function ModeButton({ active, icon, label, onClick, disabled = false }: { active: boolean; icon: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return <button type="button" aria-pressed={active} disabled={disabled} onClick={onClick} className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-45 ${active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:border-primary/50'}`}>{icon}{label}</button>;
}
