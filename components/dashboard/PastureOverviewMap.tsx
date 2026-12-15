'use client';

import 'maplibre-gl/dist/maplibre-gl.css';

import { AnimatePresence } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Minus, Plus } from 'lucide-react';

import { PastureMapControls } from '@/components/dashboard/PastureMapControls';
import { PastureMapDrawer } from '@/components/dashboard/PastureMapDrawer';
import { PastureMapCreatePanel } from '@/components/dashboard/PastureMapCreatePanel';
import { PastureMapParcelList } from '@/components/dashboard/PastureMapParcelList';
import { PastureMapZoneCreatePanel } from '@/components/dashboard/PastureMapZoneCreatePanel';
import { Tooltip } from '@/components/ui/Tooltip';
import type { PastureLabels } from '@/components/dashboard/PastureFormFields';
import type { Locale } from '@/lib/i18n/config';
import { getIntlLocale } from '@/lib/i18n/intl';
import type { CuadernoEntry } from '@/lib/domain/cuaderno/cuaderno-entries';
import type { PastureZone, PastureZonePolygon } from '@/lib/domain/pastures/pasture-zone.types';
import type { GeoJsonPosition } from '@/lib/domain/pastures/pasture-zone.types';
import type { PastureCoordinates } from '@/lib/domain/pastures/pasture-coordinates';
import type { GrazingOccupation } from '@/lib/domain/operations/operations.types';
import type { Pasture } from '@/lib/domain/pastures/pasture.types';
import type { PastureRestStatus } from '@/lib/domain/pastures/pasture-dashboard-summary';
import type { WeatherSummary } from '@/lib/domain/weather/weather.types';
import {
  mapBoundsForPastures,
  paddedMapBounds,
  OPENTOPOGRAPHY_RASTER_TILE_URL,
  OPENSTREETMAP_RASTER_STYLE,
  PNOA_WMS_TILE_URL,
  pastureBoundaryCentroid,
  pastureMapPosition,
  pastureMarkerPosition,
  polygonAreaHectares,
  type MapBounds,
  type MapLayer,
} from '@/lib/domain/pastures/pasture-map';
import { isPointInsidePasturePolygon, validatePastureZonePolygon } from '@/lib/domain/pastures/pasture-zone-geometry';

type MapViewMode = 'general' | 'occupation' | 'rest';

type PastureOverviewMapProps = {
  farmId: string;
  pastures: Pasture[];
  labels: PastureLabels;
  locale: Locale;
  selectedPastureId?: string | null;
  onSelectPasture?: (pastureId: string) => void;
  zones?: readonly PastureZone[];
  grazingOccupations?: readonly GrazingOccupation[];
  restStatuses?: readonly PastureRestStatus[];
  restTargetDays?: number;
  weather: WeatherSummary;
  activitiesByPasture?: Record<string, CuadernoEntry[]>;
  canEdit?: boolean;
  canDelete?: boolean;
};

const EMPTY_MAP_BOUNDS: MapBounds = { minLat: 41.6, maxLat: 43.8, minLng: -9.4, maxLng: -6.4 };
const PASTURE_BOUNDARY_MIN_ZOOM = 13;

function areaLabel(pasture: Pasture, locale: Locale, labels: PastureLabels) {
  if (!pasture.areaHectares) return labels.noArea;
  return `${new Intl.NumberFormat(getIntlLocale(locale), { maximumFractionDigits: 2 }).format(Number(pasture.areaHectares))} ha`;
}

function mapBoundsValue(bounds: MapBounds): [[number, number], [number, number]] {
  return [[bounds.minLng, bounds.minLat], [bounds.maxLng, bounds.maxLat]];
}

function zonePolygon(points: readonly GeoJsonPosition[]): PastureZonePolygon | null {
  return points.length >= 3 ? { type: 'Polygon', coordinates: [[...points, points[0]]] } : null;
}

function restLabel(status: PastureRestStatus | undefined, labels: PastureLabels) {
  if (!status) return labels.mapRestUnknown;
  if (status.state === 'occupied') return status.grazingDays == null ? labels.mapRestOccupied : `${labels.mapRestOccupied} · D+${status.grazingDays}`;
  if (status.restDays == null) return labels.mapRestUnknown;
  if (status.state === 'recently_grazed') return `${labels.mapRestRecent} · ${status.restDays} ${labels.mapDays}`;
  if (status.state === 'recovering') return `${labels.mapRestRecovering} · ${status.restDays} ${labels.mapDays}`;
  return `${labels.mapRestReady} · ${status.restDays} ${labels.mapDays}`;
}

function colorForStatus(pasture: Pasture, status: PastureRestStatus | undefined, mode: MapViewMode) {
  if (mode === 'occupation') return status?.state === 'occupied' || pasture.currentLotId ? '#d6655f' : status?.state === 'recovering' ? '#d69b42' : status?.state === 'ready' ? '#55ae72' : '#8a9a91';
  if (mode === 'rest') {
    if (status?.state === 'occupied') return '#d6655f';
    if (status?.state === 'recently_grazed') return '#e88e83';
    if (status?.state === 'recovering') return '#d69b42';
    if (status?.state === 'ready') return '#55ae72';
    return '#8a9a91';
  }
  if (status?.state === 'occupied' || pasture.currentLotId || pasture.pastureStatus === 'grazing') return '#d6655f';
  if (status?.state === 'recovering' || pasture.pastureStatus === 'resting') return '#d69b42';
  if (status?.state === 'ready' || pasture.pastureStatus === 'available') return '#55ae72';
  return '#6c8175';
}

function occupationTimestamp(value: string | null | undefined) {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function hasPastureBoundary(pasture: Pasture): pasture is Pasture & { boundaryGeojson: PastureZonePolygon } {
  const boundary = pasture.boundaryGeojson;
  return boundary?.type === 'Polygon'
    && Array.isArray(boundary.coordinates)
    && boundary.coordinates.some((ring) => ring.length >= 4);
}

function zoneRestStatus(zone: PastureZone, occupations: readonly GrazingOccupation[], parentStatus: PastureRestStatus | undefined, restTargetDays: number) {
  const sectorOccupations = occupations
    .filter((occupation) => occupation.sectorId === zone.id)
    .sort((left, right) => (occupationTimestamp(right.startedAt) ?? 0) - (occupationTimestamp(left.startedAt) ?? 0));
  if (sectorOccupations.length === 0) return parentStatus ? { ...parentStatus, pastureId: zone.id } : undefined;
  const activeOccupation = sectorOccupations.find((occupation) => occupation.status === 'active' && occupation.endedAt == null);
  const lastEndedOccupation = sectorOccupations
    .filter((occupation) => occupation.endedAt != null)
    .sort((left, right) => (occupationTimestamp(right.endedAt) ?? 0) - (occupationTimestamp(left.endedAt) ?? 0))[0];
  const now = Date.now();
  const grazingDays = activeOccupation?.startedAt ? Math.max(0, Math.floor((now - (occupationTimestamp(activeOccupation.startedAt) ?? now)) / 86_400_000)) : null;
  const restDays = lastEndedOccupation?.endedAt ? Math.max(0, Math.floor((now - (occupationTimestamp(lastEndedOccupation.endedAt) ?? now)) / 86_400_000)) : null;
  const state = activeOccupation ? 'occupied' : restDays == null ? 'unknown' : restDays <= 15 ? 'recently_grazed' : restDays < restTargetDays ? 'recovering' : 'ready';
  return { pastureId: zone.id, state, grazingDays, restDays, lastGrazingEndedAt: lastEndedOccupation?.endedAt ?? null, lotName: activeOccupation?.lotName ?? null } satisfies PastureRestStatus;
}

function pastureData(pastures: readonly Pasture[], restStatuses: readonly PastureRestStatus[], mode: MapViewMode, selectedPastureId: string | null, highlightedPastureId: string | null, labels: PastureLabels) {
  const statusByPasture = new Map(restStatuses.map((status) => [status.pastureId, status]));
  return {
    type: 'FeatureCollection',
    features: pastures.map((pasture) => hasPastureBoundary(pasture) ? {
      type: 'Feature',
      properties: {
        pastureId: pasture.id,
        selected: pasture.id === selectedPastureId,
        highlighted: pasture.id === highlightedPastureId,
        name: pasture.name,
        label: `${pasture.name} · ${pasture.areaHectares ? `${pasture.areaHectares} ha` : labels.noArea} · ${restLabel(statusByPasture.get(pasture.id), labels)}`,
        fillColor: colorForStatus(pasture, statusByPasture.get(pasture.id), mode),
      },
      geometry: pasture.boundaryGeojson,
    } : null).filter((feature): feature is NonNullable<typeof feature> => feature !== null),
  };
}

function zoneFillColor(zone: PastureZone, status: PastureRestStatus | undefined, mode: MapViewMode) {
  if (mode === 'occupation') return status?.state === 'occupied' ? '#d6655f' : status?.state === 'recovering' ? '#d69b42' : status?.state === 'ready' ? '#55ae72' : '#8a9a91';
  if (mode === 'rest') return status?.state === 'occupied' ? '#d6655f' : status?.state === 'recently_grazed' ? '#e88e83' : status?.state === 'recovering' ? '#d69b42' : status?.state === 'ready' ? '#55ae72' : '#8a9a91';
  return zone.kind === 'regeneration' ? '#dba843' : zone.kind === 'reserve' ? '#4ea8c7' : zone.kind === 'other' ? '#9966c5' : '#31a97e';
}

function zoneData(zones: readonly PastureZone[], occupations: readonly GrazingOccupation[], selectedZoneId: string | null, restStatuses: readonly PastureRestStatus[], restTargetDays: number, mode: MapViewMode, labels: PastureLabels) {
  const statusByPasture = new Map(restStatuses.map((status) => [status.pastureId, status]));
  return {
    type: 'FeatureCollection',
    features: zones.map((zone) => ({
      type: 'Feature',
      properties: { zoneId: zone.id, pastureId: zone.pastureId, name: zone.name, label: `${zone.name} · ${zone.areaHa.toFixed(2)} ha · ${restLabel(zoneRestStatus(zone, occupations, statusByPasture.get(zone.pastureId), restTargetDays), labels)}`, kind: zone.kind, fillColor: zoneFillColor(zone, zoneRestStatus(zone, occupations, statusByPasture.get(zone.pastureId), restTargetDays), mode), selected: zone.id === selectedZoneId },
      geometry: zone.boundaryGeojson,
    })),
  };
}

function markerStatusClass(pasture: Pasture, status: PastureRestStatus | undefined) {
  if (status?.state === 'occupied' || pasture.currentLotId || pasture.pastureStatus === 'grazing') return 'is-occupied';
  if (status?.state === 'recovering' || pasture.pastureStatus === 'resting') return 'is-recovering';
  if (status?.state === 'ready' || pasture.pastureStatus === 'available') return 'is-ready';
  return 'is-unknown';
}

function markerElement(pasture: Pasture, locale: Locale, labels: PastureLabels, status: PastureRestStatus | undefined, selected: boolean, highlighted: boolean, onSelect?: (pastureId: string) => void) {
  const element = document.createElement('button');
  element.type = 'button';
  element.dataset.pastureMapMarker = 'true';
  element.dataset.pastureId = pasture.id;
  element.className = `gandeo-map-marker ${markerStatusClass(pasture, status)}${selected ? ' is-selected' : ''}${highlighted ? ' is-highlighted' : ''}`;
  element.title = `${pasture.name} · ${areaLabel(pasture, locale, labels)}`;
  element.setAttribute('aria-label', `${pasture.name} · ${areaLabel(pasture, locale, labels)}`);
  element.addEventListener('click', () => onSelect?.(pasture.id));

  const pin = document.createElement('span');
  pin.className = 'gandeo-map-marker__pin';
  const label = document.createElement('span');
  label.className = 'gandeo-map-marker__label';
  label.textContent = '•';
  pin.append(label);
  element.append(pin);
  return element;
}

function pastureLabelElement(pasture: Pasture, locale: Locale, labels: PastureLabels, status: PastureRestStatus | undefined, mode: MapViewMode, selected: boolean, highlighted: boolean, onSelect?: (pastureId: string) => void) {
  const element = document.createElement('button');
  element.type = 'button';
  element.dataset.pastureMapLabel = 'true';
  element.dataset.pastureId = pasture.id;
  element.addEventListener('click', () => onSelect?.(pasture.id));
  const name = document.createElement('span');
  name.className = 'gandeo-map-label__name';
  name.dataset.pastureMapLabelName = 'true';
  const detail = document.createElement('span');
  detail.className = 'gandeo-map-label__detail';
  detail.dataset.pastureMapLabelDetail = 'true';
  element.append(name, detail);
  updatePastureLabel(element, pasture, locale, labels, status, mode, selected, highlighted);
  return element;
}

function updatePastureLabel(element: HTMLElement, pasture: Pasture, locale: Locale, labels: PastureLabels, status: PastureRestStatus | undefined, mode: MapViewMode, selected: boolean, highlighted: boolean) {
  const name = element.querySelector<HTMLElement>('[data-pasture-map-label-name]');
  const detail = element.querySelector<HTMLElement>('[data-pasture-map-label-detail]');
  if (name) name.textContent = pasture.name;
  if (detail) detail.textContent = `${areaLabel(pasture, locale, labels)} · ${restLabel(status, labels)}`;
  element.className = `gandeo-map-label${selected ? ' is-selected' : ''}${highlighted ? ' is-highlighted' : ''}${mode === 'rest' ? ' is-rest-mode' : ''}`;
  element.title = `${pasture.name} · ${areaLabel(pasture, locale, labels)}`;
  element.setAttribute('aria-label', `${pasture.name} · ${areaLabel(pasture, locale, labels)} · ${restLabel(status, labels)}`);
  element.setAttribute('aria-pressed', String(selected));
}

function projectedPath(map: import('maplibre-gl').Map, positions: readonly GeoJsonPosition[]) {
  return positions.map(([lng, lat]) => {
    const point = map.project([lng, lat]);
    return `${point.x},${point.y}`;
  }).join(' ');
}

function setMapMarkerVisibility(element: HTMLElement, visible: boolean) {
  element.style.display = visible ? '' : 'none';
  element.setAttribute('aria-hidden', String(!visible));
  element.tabIndex = visible ? 0 : -1;
}

function syncMarkerState(element: HTMLElement, pasture: Pasture, status: PastureRestStatus | undefined, selected: boolean, highlighted: boolean, visible: boolean) {
  element.classList.remove('is-occupied', 'is-recovering', 'is-ready', 'is-unknown');
  element.classList.add(markerStatusClass(pasture, status));
  element.classList.toggle('is-selected', selected);
  element.classList.toggle('is-highlighted', highlighted);
  setMapMarkerVisibility(element, visible);
}

export function PastureOverviewMap({ farmId, pastures, labels, locale, selectedPastureId, onSelectPasture, zones = [], grazingOccupations = [], restStatuses = [], restTargetDays = 35, weather, activitiesByPasture = {}, canEdit = false, canDelete = false }: PastureOverviewMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapShellRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('maplibre-gl').Map | null>(null);
  const maplibreRef = useRef<typeof import('maplibre-gl') | null>(null);
  const markersRef = useRef(new Map<string, import('maplibre-gl').Marker>());
  const boundaryLabelsRef = useRef(new Map<string, import('maplibre-gl').Marker>());
  const newPasturePointMarkersRef = useRef(new Map<number, import('maplibre-gl').Marker>());
  const zoneDrawingPointMarkersRef = useRef(new Map<number, import('maplibre-gl').Marker>());
  const selectionRef = useRef<(pastureId: string, zoneId?: string | null) => void>(() => undefined);
  const createModeRef = useRef(false);
  const newPasturePointsRef = useRef<GeoJsonPosition[]>([]);
  const zoneDrawingPastureIdRef = useRef<string | null>(null);
  const zoneDrawingPointsRef = useRef<GeoJsonPosition[]>([]);
  const bounds = useMemo(() => {
    const rawBounds = mapBoundsForPastures(pastures);
    return rawBounds ? paddedMapBounds(rawBounds) : paddedMapBounds(EMPTY_MAP_BOUNDS, 0);
  }, [pastures]);
  const mappedPastures = useMemo(() => pastures.filter((pasture) => Boolean(pastureMapPosition(pasture))), [pastures]);
  const markerPastures = useMemo(() => pastures.filter((pasture) => Boolean(pastureMapPosition(pasture))), [pastures]);
  const [mapReady, setMapReady] = useState(false);
  const [viewMode, setViewMode] = useState<MapViewMode>('general');
  const [showZones, setShowZones] = useState(true);
  const [internalSelectedPastureId, setInternalSelectedPastureId] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [isCreatingPasture, setIsCreatingPasture] = useState(false);
  const [editingPasture, setEditingPasture] = useState<Pasture | null>(null);
  const [surfacePaths, setSurfacePaths] = useState<{ id: string; path: string }[]>([]);
  const [newPasturePoints, setNewPasturePoints] = useState<GeoJsonPosition[]>([]);
  const [newPastureCoordinates, setNewPastureCoordinates] = useState<PastureCoordinates | null>(null);
  const [mapLayer, setMapLayer] = useState<MapLayer>('satellite');
  const [hoveredPastureId, setHoveredPastureId] = useState<string | null>(null);
  const [mapViewportRevision, setMapViewportRevision] = useState(0);
  const [projectedNewPasture, setProjectedNewPasture] = useState('');
  const [zoneDrawingPastureId, setZoneDrawingPastureId] = useState<string | null>(null);
  const [zoneDrawingPoints, setZoneDrawingPoints] = useState<GeoJsonPosition[]>([]);
  const [zoneDrawingReady, setZoneDrawingReady] = useState(false);
  const [zoneDrawingError, setZoneDrawingError] = useState<string | null>(null);
  const [projectedZoneDrawing, setProjectedZoneDrawing] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isFullscreenFallback, setIsFullscreenFallback] = useState(false);
  const [fullscreenPortalContainer, setFullscreenPortalContainer] = useState<HTMLElement | null>(null);
  const mapIsFullscreen = isFullscreen || isFullscreenFallback;
  const activeSelectedPastureId = selectedPastureId === undefined ? internalSelectedPastureId : selectedPastureId;
  const selectedPasture = mappedPastures.find((pasture) => pasture.id === activeSelectedPastureId) ?? null;
  const selectedZone = zones.find((zone) => zone.id === selectedZoneId) ?? null;
  const selectedRestStatus = restStatuses.find((status) => status.pastureId === selectedPasture?.id);
  const selectedZoneRestStatus = selectedZone ? zoneRestStatus(selectedZone, grazingOccupations, selectedRestStatus, restTargetDays) : selectedRestStatus;
  const newPastureAreaHectares = useMemo(() => polygonAreaHectares(newPasturePoints), [newPasturePoints]);
  const zoneDrawingPasture = mappedPastures.find((pasture) => pasture.id === zoneDrawingPastureId) ?? null;
  const zoneDrawingAreaHectares = useMemo(() => {
    const polygon = zonePolygon(zoneDrawingPoints);
    if (!polygon || !zoneDrawingPasture || !hasPastureBoundary(zoneDrawingPasture)) return null;
    try {
      return validatePastureZonePolygon(polygon, zoneDrawingPasture.boundaryGeojson).areaHa;
    } catch {
      return null;
    }
  }, [zoneDrawingPasture, zoneDrawingPoints]);

  const toggleFullscreen = useCallback(async () => {
    const element = mapShellRef.current;
    if (!element) return;
    try {
      if (document.fullscreenElement === element) {
        await document.exitFullscreen();
      } else if (element.requestFullscreen) {
        await element.requestFullscreen();
      } else {
        setIsFullscreenFallback(true);
      }
    } catch {
      // Browsers can reject fullscreen when the gesture is interrupted. The
      // normal map remains fully usable, so keep the interaction recoverable.
    }
  }, [setIsFullscreenFallback]);

  useEffect(() => {
    const onFullscreenChange = () => {
      const active = document.fullscreenElement === mapShellRef.current;
      setIsFullscreen(active);
      if (active) setIsFullscreenFallback(false);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    if (!isFullscreenFallback) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsFullscreenFallback(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isFullscreenFallback]);

  useEffect(() => {
    if (!mapReady) return;
    const frame = window.requestAnimationFrame(() => mapRef.current?.resize());
    return () => window.cancelAnimationFrame(frame);
  }, [mapIsFullscreen, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.getCanvas().style.cursor = zoneDrawingPastureId ? 'crosshair' : '';
    return () => {
      map.getCanvas().style.cursor = '';
    };
  }, [mapReady, zoneDrawingPastureId]);

  useEffect(() => {
    setFullscreenPortalContainer(mapIsFullscreen ? mapShellRef.current : null);
  }, [mapIsFullscreen]);

  const fitToPastures = useCallback(() => {
    if (!mapRef.current || !bounds) return;
    mapRef.current.fitBounds(mapBoundsValue(bounds), { padding: 48, maxZoom: 15, duration: 500 });
  }, [bounds]);

  function updateNewPastureCoordinates(points: readonly GeoJsonPosition[]) {
    if (points.length === 0) {
      setNewPastureCoordinates(null);
      return;
    }
    setNewPastureCoordinates({
      lat: points.reduce((sum, [, lat]) => sum + lat, 0) / points.length,
      lng: points.reduce((sum, [lng]) => sum + lng, 0) / points.length,
    });
  }

  function clearNewPasturePointMarkers() {
    newPasturePointMarkersRef.current.forEach((marker) => marker.remove());
    newPasturePointMarkersRef.current.clear();
  }

  function clearZoneDrawingPointMarkers() {
    zoneDrawingPointMarkersRef.current.forEach((marker) => marker.remove());
    zoneDrawingPointMarkersRef.current.clear();
  }

  function startNewPasture() {
    setEditingPasture(null);
    createModeRef.current = true;
    clearNewPasturePointMarkers();
    newPasturePointsRef.current = [];
    setIsCreatingPasture(true);
    setNewPasturePoints([]);
    setNewPastureCoordinates(null);
    setInternalSelectedPastureId(null);
    setSelectedZoneId(null);
  }

  function cancelNewPasture() {
    setEditingPasture(null);
    createModeRef.current = false;
    clearNewPasturePointMarkers();
    newPasturePointsRef.current = [];
    setIsCreatingPasture(false);
    setNewPasturePoints([]);
    setNewPastureCoordinates(null);
    setProjectedNewPasture('');
  }

  function startZoneDrawing(pastureId: string) {
    const pasture = mappedPastures.find((item) => item.id === pastureId);
    if (!pasture || !hasPastureBoundary(pasture)) return;
    zoneDrawingPastureIdRef.current = pasture.id;
    zoneDrawingPointsRef.current = [];
    createModeRef.current = false;
    clearZoneDrawingPointMarkers();
    setZoneDrawingPastureId(pasture.id);
    setZoneDrawingPoints([]);
    setZoneDrawingReady(false);
    setZoneDrawingError(null);
    setInternalSelectedPastureId(null);
    setSelectedZoneId(null);
    const extent = mapBoundsForPastures([pasture]);
    if (extent) mapRef.current?.fitBounds(mapBoundsValue(extent), { padding: 110, maxZoom: 17, duration: 500 });
  }

  function cancelZoneDrawing() {
    const pastureId = zoneDrawingPastureIdRef.current;
    zoneDrawingPastureIdRef.current = null;
    zoneDrawingPointsRef.current = [];
    clearZoneDrawingPointMarkers();
    setZoneDrawingPastureId(null);
    setZoneDrawingPoints([]);
    setZoneDrawingReady(false);
    setZoneDrawingError(null);
    if (pastureId) setInternalSelectedPastureId(pastureId);
  }

  function resetZoneDrawing() {
    zoneDrawingPointsRef.current = [];
    setZoneDrawingPoints([]);
    setZoneDrawingReady(false);
    setZoneDrawingError(null);
  }

  function undoZoneDrawingPoint() {
    const nextPoints = zoneDrawingPointsRef.current.slice(0, -1);
    zoneDrawingPointsRef.current = nextPoints;
    setZoneDrawingPoints(nextPoints);
    setZoneDrawingReady(false);
    setZoneDrawingError(null);
  }

  function finishZoneDrawing() {
    const polygon = zonePolygon(zoneDrawingPointsRef.current);
    if (!polygon || !zoneDrawingPasture || !hasPastureBoundary(zoneDrawingPasture)) {
      setZoneDrawingError(labels.zoneMinimumPoints);
      return;
    }
    try {
      validatePastureZonePolygon(polygon, zoneDrawingPasture.boundaryGeojson);
      setZoneDrawingReady(true);
      setZoneDrawingError(null);
    } catch (error) {
      setZoneDrawingReady(false);
      setZoneDrawingError(error instanceof Error && error.message === 'pasture_zone_outside_parcel' ? labels.errors.zoneOutsideParcel : labels.errors.zoneGeometryInvalid);
    }
  }

  function editSurface(pasture: Pasture) {
    const points = pasture.boundaryGeojson?.coordinates[0]?.slice(0, -1) ?? [];
    setEditingPasture(pasture);
    createModeRef.current = true;
    newPasturePointsRef.current = points;
    setNewPasturePoints(points);
    setNewPastureCoordinates(pastureMapPosition(pasture));
    setIsCreatingPasture(true);
    const extent = mapBoundsForPastures([pasture]);
    if (extent) mapRef.current?.fitBounds(mapBoundsValue(extent), { padding: 100, maxZoom: 17, duration: 500 });
  }

  useEffect(() => {
    selectionRef.current = (pastureId, zoneId = null) => {
      setInternalSelectedPastureId(pastureId);
      setSelectedZoneId(zoneId);
      onSelectPasture?.(pastureId);
      const selected = mappedPastures.find((pasture) => pasture.id === pastureId);
      const selectedCoordinates = selected ? pastureMapPosition(selected) : null;
      if (selectedCoordinates && mapRef.current) {
        mapRef.current.flyTo({ center: [selectedCoordinates.lng, selectedCoordinates.lat], zoom: Math.max(mapRef.current.getZoom(), 14), essential: true });
      }
    };
  }, [mappedPastures, onSelectPasture]);

  useEffect(() => {
    if (!bounds || !mapContainerRef.current) return;
    let disposed = false;
    let map: import('maplibre-gl').Map | null = null;

    void import('maplibre-gl').then((maplibregl) => {
      if (disposed || !mapContainerRef.current) return;
      map = new maplibregl.Map({ container: mapContainerRef.current, style: OPENSTREETMAP_RASTER_STYLE, bounds: mapBoundsValue(bounds), fitBoundsOptions: { padding: 48, maxZoom: 15 }, attributionControl: { compact: true } });
      maplibreRef.current = maplibregl;
      mapRef.current = map;
      map.once('load', () => {
        if (disposed || !map) return;
        map.addSource('pnoa-orthophoto', { type: 'raster', tiles: [PNOA_WMS_TILE_URL], tileSize: 256, attribution: '© Instituto Geográfico Nacional · PNOA' });
        map.addLayer({ id: 'pnoa-orthophoto', type: 'raster', source: 'pnoa-orthophoto', layout: { visibility: 'visible' }, paint: { 'raster-opacity': 0.96 } });
        map.addSource('relief-topography', { type: 'raster', tiles: [OPENTOPOGRAPHY_RASTER_TILE_URL], tileSize: 256, attribution: '© OpenTopoMap · OpenStreetMap contributors' });
        map.addLayer({ id: 'relief-topography', type: 'raster', source: 'relief-topography', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.96 } });
        map.addSource('pastures-source', { type: 'geojson', data: pastureData(pastures, restStatuses, viewMode, activeSelectedPastureId, hoveredPastureId, labels) as never });
        map.addLayer({ id: 'pastures-fill', type: 'fill', source: 'pastures-source', minzoom: PASTURE_BOUNDARY_MIN_ZOOM, paint: { 'fill-color': ['get', 'fillColor'], 'fill-opacity': 0 } });
        map.addLayer({ id: 'pastures-line', type: 'line', source: 'pastures-source', minzoom: PASTURE_BOUNDARY_MIN_ZOOM, paint: { 'line-color': ['case', ['boolean', ['get', 'selected'], false], '#f6d36c', ['boolean', ['get', 'highlighted'], false], '#ffffff', '#f4f7ed'], 'line-width': ['case', ['boolean', ['get', 'selected'], false], 4, ['boolean', ['get', 'highlighted'], false], 3, 2], 'line-opacity': 0 } });
        map.addSource('zones-source', { type: 'geojson', data: zoneData(zones, grazingOccupations, selectedZoneId, restStatuses, restTargetDays, viewMode, labels) as never });
        map.addLayer({ id: 'zones-fill', type: 'fill', source: 'zones-source', layout: { visibility: 'visible' }, paint: { 'fill-color': ['get', 'fillColor'], 'fill-opacity': ['case', ['boolean', ['get', 'selected'], false], 0.52, 0.32] } });
        map.addLayer({ id: 'zones-line', type: 'line', source: 'zones-source', layout: { visibility: 'visible' }, paint: { 'line-color': ['case', ['boolean', ['get', 'selected'], false], '#f6d36c', '#fff8dc'], 'line-width': ['case', ['boolean', ['get', 'selected'], false], 4, 2], 'line-dasharray': [2, 1.5] } });
        map.addLayer({ id: 'zones-labels', type: 'symbol', source: 'zones-source', layout: { 'text-field': ['get', 'label'], 'text-size': 10, 'text-font': ['Open Sans Bold'], 'text-anchor': 'center', 'text-allow-overlap': true }, paint: { 'text-color': '#102017', 'text-halo-color': '#fff8dc', 'text-halo-width': 1.25 } });
        const clickPasture = (event: import('maplibre-gl').MapMouseEvent) => {
          if (createModeRef.current || zoneDrawingPastureIdRef.current) return;
          const feature = map?.queryRenderedFeatures(event.point, { layers: ['pastures-fill'] })[0];
          const pastureId = feature?.properties?.pastureId;
          if (typeof pastureId === 'string') selectionRef.current(pastureId);
        };
        const clickZone = (event: import('maplibre-gl').MapMouseEvent) => {
          if (createModeRef.current || zoneDrawingPastureIdRef.current) return;
          const feature = map?.queryRenderedFeatures(event.point, { layers: ['zones-fill'] })[0];
          const pastureId = feature?.properties?.pastureId;
          const zoneId = feature?.properties?.zoneId;
          if (typeof pastureId === 'string') selectionRef.current(pastureId, typeof zoneId === 'string' ? zoneId : null);
        };
        map.on('click', 'pastures-fill', clickPasture);
        map.on('click', 'pastures-line', clickPasture);
        map.on('click', 'zones-fill', clickZone);
        map.on('click', 'zones-line', clickZone);
        const clickMap = (event: import('maplibre-gl').MapMouseEvent) => {
          const drawingPastureId = zoneDrawingPastureIdRef.current;
          if (drawingPastureId) {
            const pasture = pastures.find((item) => item.id === drawingPastureId);
            const point = [event.lngLat.lng, event.lngLat.lat] as GeoJsonPosition;
            if (!pasture || !hasPastureBoundary(pasture)) return;
            try {
              if (!isPointInsidePasturePolygon(point, pasture.boundaryGeojson)) {
                setZoneDrawingError(labels.errors.zoneOutsideParcel);
                return;
              }
            } catch {
              setZoneDrawingError(labels.errors.zoneParcelGeometryInvalid);
              return;
            }
            const nextPoints = [...zoneDrawingPointsRef.current, point];
            zoneDrawingPointsRef.current = nextPoints;
            setZoneDrawingPoints(nextPoints);
            setZoneDrawingError(null);
            setZoneDrawingReady(false);
            return;
          }
          if (!createModeRef.current) return;
          const nextPoints = [...newPasturePointsRef.current, [event.lngLat.lng, event.lngLat.lat] as GeoJsonPosition];
          newPasturePointsRef.current = nextPoints;
          setNewPasturePoints(nextPoints);
          updateNewPastureCoordinates(nextPoints);
        };
        map.on('click', clickMap);
        map.on('mouseenter', 'pastures-fill', () => { if (map) map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', 'pastures-fill', () => { if (map) map.getCanvas().style.cursor = ''; });
        map.on('mouseenter', 'zones-fill', () => { if (map) map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', 'zones-fill', () => { if (map) map.getCanvas().style.cursor = ''; });
        setMapReady(true);
      });
    });

    const markers = markersRef.current;
    const boundaryLabels = boundaryLabelsRef.current;
    return () => {
      disposed = true;
      createModeRef.current = false;
      zoneDrawingPastureIdRef.current = null;
      zoneDrawingPointsRef.current = [];
      newPasturePointsRef.current = [];
      markers.forEach((marker) => marker.remove());
      markers.clear();
      boundaryLabels.forEach((marker) => marker.remove());
      boundaryLabels.clear();
      clearNewPasturePointMarkers();
      clearZoneDrawingPointMarkers();
      mapRef.current = null;
      maplibreRef.current = null;
      setMapReady(false);
      map?.remove();
    };
  // The map is recreated only when its geographic extent changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bounds]);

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
    map.on('zoom', refreshOverlay);
    map.on('resize', refreshOverlay);
    map.on('rotate', refreshOverlay);
    map.on('pitch', refreshOverlay);
    refreshOverlay();
    return () => {
      map.off('move', refreshOverlay);
      map.off('zoom', refreshOverlay);
      map.off('resize', refreshOverlay);
      map.off('rotate', refreshOverlay);
      map.off('pitch', refreshOverlay);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, [mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) {
      setProjectedNewPasture('');
      return;
    }
    void mapViewportRevision;
    setProjectedNewPasture(projectedPath(map, newPasturePoints));
  }, [mapReady, mapViewportRevision, newPasturePoints]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !zoneDrawingPastureId) {
      setProjectedZoneDrawing('');
      return;
    }
    void mapViewportRevision;
    setProjectedZoneDrawing(projectedPath(map, zoneDrawingPoints));
  }, [mapReady, mapViewportRevision, zoneDrawingPastureId, zoneDrawingPoints]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || map.getZoom() < PASTURE_BOUNDARY_MIN_ZOOM) {
      setSurfacePaths([]);
      return;
    }
    setSurfacePaths(pastures.filter(hasPastureBoundary).filter((pasture) => pasture.id !== editingPasture?.id).map((pasture) => ({
      id: pasture.id,
      path: pasture.boundaryGeojson.coordinates.map((ring) => `M ${projectedPath(map, ring).replaceAll(' ', ' L ')} Z`).join(' '),
    })));
    void mapViewportRevision;
  }, [mapReady, mapViewportRevision, pastures, editingPasture]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const pastureSource = map.getSource('pastures-source') as { setData?: (data: unknown) => void } | undefined;
    const zonesSource = map.getSource('zones-source') as { setData?: (data: unknown) => void } | undefined;
    pastureSource?.setData?.(pastureData(pastures, restStatuses, viewMode, activeSelectedPastureId, hoveredPastureId, labels));
    zonesSource?.setData?.(zoneData(zones, grazingOccupations, selectedZoneId, restStatuses, restTargetDays, viewMode, labels));
  }, [activeSelectedPastureId, grazingOccupations, hoveredPastureId, labels, mapReady, pastures, restStatuses, restTargetDays, selectedZoneId, viewMode, zones]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const visibilityByLayer: Record<MapLayer, { osm: 'visible' | 'none'; satellite: 'visible' | 'none'; relief: 'visible' | 'none' }> = {
      standard: { osm: 'visible', satellite: 'none', relief: 'none' },
      satellite: { osm: 'none', satellite: 'visible', relief: 'none' },
      relief: { osm: 'none', satellite: 'none', relief: 'visible' },
    };
    const visibility = visibilityByLayer[mapLayer];
    if (map.getLayer('openstreetmap')) map.setLayoutProperty('openstreetmap', 'visibility', visibility.osm);
    if (map.getLayer('pnoa-orthophoto')) map.setLayoutProperty('pnoa-orthophoto', 'visibility', visibility.satellite);
    if (map.getLayer('relief-topography')) map.setLayoutProperty('relief-topography', 'visibility', visibility.relief);
  }, [mapLayer, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    for (const layerId of ['zones-fill', 'zones-line', 'zones-labels']) {
      if (map.getLayer(layerId)) map.setLayoutProperty(layerId, 'visibility', showZones ? 'visible' : 'none');
    }
  }, [mapReady, showZones]);

  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = maplibreRef.current;
    if (!map || !maplibregl || !mapReady) return;
    const currentIds = new Set(markerPastures.map((pasture) => pasture.id));
    markersRef.current.forEach((marker, pastureId) => {
      if (!currentIds.has(pastureId)) {
        marker.remove();
        markersRef.current.delete(pastureId);
      }
    });
    markerPastures.forEach((pasture) => {
      const coordinates = pastureMarkerPosition(pasture) ?? pastureBoundaryCentroid(pasture.boundaryGeojson);
      if (!coordinates) return;
      const existingMarker = markersRef.current.get(pasture.id);
      const status = restStatuses.find((item) => item.pastureId === pasture.id);
      const visible = !hasPastureBoundary(pasture) || map.getZoom() < PASTURE_BOUNDARY_MIN_ZOOM;
      if (existingMarker) {
        existingMarker.setLngLat([coordinates.lng, coordinates.lat]);
        syncMarkerState(existingMarker.getElement(), pasture, status, pasture.id === activeSelectedPastureId, pasture.id === hoveredPastureId, visible);
        return;
      }
      const marker = new maplibregl.Marker({
        element: markerElement(pasture, locale, labels, status, pasture.id === activeSelectedPastureId, pasture.id === hoveredPastureId, (pastureId) => selectionRef.current(pastureId)),
        anchor: 'bottom',
      }).setLngLat([coordinates.lng, coordinates.lat]).addTo(map);
      setMapMarkerVisibility(marker.getElement(), visible);
      markersRef.current.set(pasture.id, marker);
    });
    void mapViewportRevision;
  }, [activeSelectedPastureId, hoveredPastureId, labels, locale, mapReady, mapViewportRevision, markerPastures, restStatuses]);

  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = maplibreRef.current;
    if (!map || !maplibregl || !mapReady) return;
    const polygonPastures = mappedPastures.filter((pasture) => hasPastureBoundary(pasture) && pastureBoundaryCentroid(pasture.boundaryGeojson));
    const showBoundaryLabels = map.getZoom() >= PASTURE_BOUNDARY_MIN_ZOOM;
    const currentIds = new Set(polygonPastures.map((pasture) => pasture.id));
    boundaryLabelsRef.current.forEach((marker, pastureId) => {
      if (!currentIds.has(pastureId)) {
        marker.remove();
        boundaryLabelsRef.current.delete(pastureId);
      }
    });
    polygonPastures.forEach((pasture) => {
      const centroid = pastureBoundaryCentroid(pasture.boundaryGeojson);
      if (!centroid) return;
      const status = restStatuses.find((item) => item.pastureId === pasture.id);
      const selected = pasture.id === activeSelectedPastureId;
      const highlighted = pasture.id === hoveredPastureId;
      const existingMarker = boundaryLabelsRef.current.get(pasture.id);
      if (existingMarker) {
        existingMarker.setLngLat([centroid.lng, centroid.lat]);
        updatePastureLabel(existingMarker.getElement(), pasture, locale, labels, status, viewMode, selected, highlighted);
        setMapMarkerVisibility(existingMarker.getElement(), showBoundaryLabels);
        return;
      }
      const marker = new maplibregl.Marker({ element: pastureLabelElement(pasture, locale, labels, status, viewMode, selected, highlighted, (pastureId) => selectionRef.current(pastureId)), anchor: 'center' })
        .setLngLat([centroid.lng, centroid.lat])
        .addTo(map);
      setMapMarkerVisibility(marker.getElement(), showBoundaryLabels);
      boundaryLabelsRef.current.set(pasture.id, marker);
    });
    void mapViewportRevision;
  }, [activeSelectedPastureId, hoveredPastureId, labels, locale, mapReady, mapViewportRevision, mappedPastures, restStatuses, viewMode]);

  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = maplibreRef.current;
    if (!map || !maplibregl || !mapReady || !isCreatingPasture) {
      clearNewPasturePointMarkers();
      return;
    }
    clearNewPasturePointMarkers();
    newPasturePoints.forEach(([lng, lat], index) => {
      const point = document.createElement('button');
      point.type = 'button';
      point.className = 'gandeo-map-drawing-point';
      point.textContent = String(index + 1);
      point.title = `${labels.mapNewPasturePoint} ${index + 1}`;
      point.setAttribute('aria-label', `${labels.mapNewPasturePoint} ${index + 1}`);
      point.addEventListener('click', (event) => event.stopPropagation());
      const marker = new maplibregl.Marker({ element: point, anchor: 'center', draggable: true }).setLngLat([lng, lat]).addTo(map);
      marker.on('dragend', () => {
        const position = marker.getLngLat();
        const nextPoints = [...newPasturePointsRef.current];
        if (!nextPoints[index]) return;
        nextPoints[index] = [position.lng, position.lat];
        newPasturePointsRef.current = nextPoints;
        setNewPasturePoints(nextPoints);
        updateNewPastureCoordinates(nextPoints);
      });
      newPasturePointMarkersRef.current.set(index, marker);
    });
  }, [isCreatingPasture, labels.mapNewPasturePoint, mapReady, newPasturePoints]);

  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = maplibreRef.current;
    if (!map || !maplibregl || !mapReady || !zoneDrawingPastureId) {
      clearZoneDrawingPointMarkers();
      return;
    }
    clearZoneDrawingPointMarkers();
    zoneDrawingPoints.forEach(([lng, lat], index) => {
      const point = document.createElement('button');
      point.type = 'button';
      point.className = 'gandeo-map-drawing-point';
      point.textContent = String(index + 1);
      point.title = `${labels.zonePoints} ${index + 1}`;
      point.setAttribute('aria-label', `${labels.zonePoints} ${index + 1}`);
      point.addEventListener('click', (event) => event.stopPropagation());
      const marker = new maplibregl.Marker({ element: point, anchor: 'center' }).setLngLat([lng, lat]).addTo(map);
      zoneDrawingPointMarkersRef.current.set(index, marker);
    });
  }, [labels.zonePoints, mapReady, zoneDrawingPastureId, zoneDrawingPoints]);

  return (
    <div ref={mapShellRef} data-pasture-overview-map data-pasture-map-fullscreen={mapIsFullscreen ? 'true' : 'false'} className={mapIsFullscreen ? 'fixed inset-0 z-[100] h-screen w-screen overflow-hidden bg-[#d9e4db]' : 'relative min-h-[34rem] overflow-hidden rounded-[1.5rem] bg-[#d9e4db]'} role="region" aria-label={labels.mapDescription}>
      {bounds ? (
        <>
          <div ref={mapContainerRef} data-pasture-map-canvas className={mapIsFullscreen ? 'h-screen w-full' : 'h-[min(76svh,58rem)] min-h-[34rem] w-full'} aria-label={labels.mapDescription} />
          <svg data-pasture-surfaces aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] h-full w-full">
            {surfacePaths.map(({ id, path }) => {
              const pasture = pastures.find((item) => item.id === id)!;
              const selected = id === activeSelectedPastureId;
              return <path key={id} d={path} fillRule="evenodd" fill={colorForStatus(pasture, restStatuses.find((item) => item.pastureId === id), viewMode)} fillOpacity={selected ? 0.5 : 0.35} stroke={selected ? '#f6d36c' : '#ffffff'} strokeWidth={selected ? 4 : 2.5} strokeLinejoin="round" />;
            })}
          </svg>
          {isCreatingPasture ? <svg data-pasture-new-parcel-overlay aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] h-full w-full" width="100%" height="100%">
            {newPasturePoints.length >= 3 ? <polygon points={`${projectedNewPasture} ${projectedNewPasture.split(' ')[0] ?? ''}`} fill="#55d98a" fillOpacity="0.44" stroke="#fff8dc" strokeWidth="4" strokeLinejoin="round" /> : null}
            {newPasturePoints.length >= 2 ? <polyline points={projectedNewPasture} fill="none" stroke="#f6c95c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /> : null}
          </svg> : null}
          {zoneDrawingPastureId ? <svg data-pasture-zone-map-drawing-overlay aria-hidden="true" className="pointer-events-none absolute inset-0 z-[2] h-full w-full" width="100%" height="100%">
            {zoneDrawingPoints.length >= 3 ? <polygon points={`${projectedZoneDrawing} ${projectedZoneDrawing.split(' ')[0] ?? ''}`} fill="#55d98a" fillOpacity="0.42" stroke="#fff8dc" strokeWidth="4" strokeLinejoin="round" /> : null}
            {zoneDrawingPoints.length >= 2 ? <polyline points={projectedZoneDrawing} fill="none" stroke="#f6c95c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /> : null}
            {zoneDrawingPoints.map((_, index) => {
              const point = projectedZoneDrawing.split(' ')[index]?.split(',').map(Number);
              if (!point || point.length !== 2 || point.some((value) => !Number.isFinite(value))) return null;
              return <g key={`zone-drawing-point-${index}`}><circle cx={point[0]} cy={point[1]} r="13" fill="#f6c95c" stroke="#102017" strokeWidth="4" /><text x={point[0]} y={point[1]} fill="#102017" fontSize="11" fontWeight="800" textAnchor="middle" dominantBaseline="central">{index + 1}</text></g>;
            })}
          </svg> : null}
          <PastureMapControls onFit={fitToPastures} onFullscreenToggle={toggleFullscreen} isFullscreen={mapIsFullscreen} onAddPasture={canEdit && !zoneDrawingPastureId ? startNewPasture : undefined} viewMode={viewMode} onViewModeChange={setViewMode} mapLayer={mapLayer} onMapLayerChange={setMapLayer} labels={labels} showZones={showZones} onToggleZones={() => setShowZones((value) => !value)} />
          {!isCreatingPasture && !zoneDrawingPastureId ? <PastureMapParcelList pastures={pastures} labels={labels} selectedPastureId={activeSelectedPastureId} hoveredPastureId={hoveredPastureId} onHover={setHoveredPastureId} onSelect={(pastureId) => selectionRef.current(pastureId)} /> : null}
          <div data-pasture-map-zoom-controls className="absolute right-4 top-4 z-10 grid overflow-hidden rounded-xl border border-black/15 bg-white/95 shadow-xl">
            <Tooltip content={labels.mapZoomIn} side="left"><button type="button" onClick={() => mapRef.current?.zoomIn({ duration: 300 })} aria-label={labels.mapZoomIn} className="grid h-10 w-10 place-items-center border-b border-black/10 text-xl font-semibold text-[#102017] transition hover:bg-[#eff6ed] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"> <Plus className="h-5 w-5" aria-hidden="true" /></button></Tooltip>
            <Tooltip content={labels.mapZoomOut} side="left"><button type="button" onClick={() => mapRef.current?.zoomOut({ duration: 300 })} aria-label={labels.mapZoomOut} className="grid h-10 w-10 place-items-center text-xl font-semibold text-[#102017] transition hover:bg-[#eff6ed] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"><Minus className="h-5 w-5" aria-hidden="true" /></button></Tooltip>
          </div>
          <div data-pasture-map-legend className="pointer-events-none absolute bottom-4 left-1/2 z-10 max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-2xl border border-white/30 bg-[#102017]/90 px-3 py-2.5 text-[11px] text-white shadow-lg backdrop-blur">
            <p className="mb-1 font-bold text-white/80">{viewMode === 'rest' ? labels.mapRestLegendTitle : labels.mapLegendTitle}</p>
            <div className="flex flex-wrap gap-x-3 gap-y-1.5">
              <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-[#d6655f]" />{labels.mapLegendOccupied}</span>
              <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-[#d69b42]" />{labels.mapLegendRecovering}</span>
              <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-[#55ae72]" />{labels.mapLegendReady}</span>
            </div>
          </div>
          <AnimatePresence initial={false}>
            {!isCreatingPasture && !zoneDrawingPastureId && selectedPasture ? <PastureMapDrawer key={selectedPasture.id} onEditSurface={() => editSurface(selectedPasture)} pasture={selectedPasture} zone={selectedZone} restStatus={selectedZoneRestStatus} weather={weather} labels={labels} locale={locale} canEdit={canEdit} canDelete={canDelete} zones={zones.filter((zone) => zone.pastureId === selectedPasture.id)} activities={activitiesByPasture[selectedPasture.id] ?? []} portalContainer={fullscreenPortalContainer} onClose={() => { setInternalSelectedPastureId(null); setSelectedZoneId(null); }} onAddZone={hasPastureBoundary(selectedPasture) ? () => startZoneDrawing(selectedPasture.id) : undefined} /> : null}
          </AnimatePresence>
          <AnimatePresence initial={false}>
            {isCreatingPasture ? <PastureMapCreatePanel editingPasture={editingPasture} locale={locale} farmId={farmId} labels={labels} points={newPasturePoints} coordinates={newPastureCoordinates} areaHectares={newPastureAreaHectares} onLocationSelect={(coordinates) => { if (newPasturePoints.length === 0) setNewPastureCoordinates(coordinates); mapRef.current?.flyTo({ center: [coordinates.lng, coordinates.lat], zoom: 16, essential: true }); }} onUndo={() => { const next = newPasturePoints.slice(0, -1); newPasturePointsRef.current = next; setNewPasturePoints(next); updateNewPastureCoordinates(next); }} onReset={() => { newPasturePointsRef.current = []; setNewPasturePoints([]); setNewPastureCoordinates(null); clearNewPasturePointMarkers(); }} onCancel={cancelNewPasture} /> : null}
          </AnimatePresence>
          {zoneDrawingPasture ? <PastureMapZoneCreatePanel pasture={zoneDrawingPasture} farmId={farmId} locale={locale} labels={labels} points={zoneDrawingPoints} areaHectares={zoneDrawingAreaHectares} readyToName={zoneDrawingReady} error={zoneDrawingError} onFinish={finishZoneDrawing} onUndo={undoZoneDrawingPoint} onReset={resetZoneDrawing} onCancel={cancelZoneDrawing} /> : null}
        </>
      ) : (
        <div className="flex min-h-[22rem] flex-col items-center justify-center gap-3 p-6 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary"><Compass className="h-7 w-7" aria-hidden="true" /></span>
          <p className="max-w-sm text-sm text-muted-foreground">{labels.mapEmpty}</p>
        </div>
      )}
    </div>
  );
}
