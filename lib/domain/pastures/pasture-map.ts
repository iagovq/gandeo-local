import type { StyleSpecification } from 'maplibre-gl';
import { getPastureCoordinates, type PastureCoordinates } from '@/lib/domain/pastures/pasture-coordinates';
import type { PastureZonePolygon } from '@/lib/domain/pastures/pasture-zone.types';

export const OPENFREEMAP_LIBERTY_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
export type MapLayer = 'standard' | 'satellite' | 'relief';
export const OPENSTREETMAP_RASTER_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    openstreetmap: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [{ id: 'openstreetmap', type: 'raster', source: 'openstreetmap' }],
};
export const PNOA_WMS_TILE_URL = 'https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage&STYLES=&FORMAT=image/png&TRANSPARENT=false&CRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256';
export const OPENTOPOGRAPHY_RASTER_TILE_URL = 'https://tile.opentopomap.org/{z}/{x}/{y}.png';

export type MapBounds = {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
};

export function mapBoundsForCoordinates(coordinates: readonly PastureCoordinates[]): MapBounds | null {
  if (coordinates.length === 0) return null;
  return {
    minLat: Math.min(...coordinates.map((coordinate) => coordinate.lat)),
    maxLat: Math.max(...coordinates.map((coordinate) => coordinate.lat)),
    minLng: Math.min(...coordinates.map((coordinate) => coordinate.lng)),
    maxLng: Math.max(...coordinates.map((coordinate) => coordinate.lng)),
  };
}

export function paddedMapBounds(bounds: MapBounds, ratio = 0.14, minimumPadding = 0.004): MapBounds {
  const latPadding = Math.max((bounds.maxLat - bounds.minLat) * ratio, minimumPadding);
  const lngPadding = Math.max((bounds.maxLng - bounds.minLng) * ratio, minimumPadding);
  return {
    minLat: bounds.minLat - latPadding,
    maxLat: bounds.maxLat + latPadding,
    minLng: bounds.minLng - lngPadding,
    maxLng: bounds.maxLng + lngPadding,
  };
}

export function pastureMarkerPosition(pasture: { centroidLat: string | number | null; centroidLng: string | number | null; coordinates?: unknown }) {
  return getPastureCoordinates(pasture);
}

function boundaryPositions(boundary: PastureZonePolygon | null | undefined) {
  return boundary?.coordinates.flatMap((ring) => ring.slice(0, -1)) ?? [];
}

export function pastureBoundaryCentroid(boundary: PastureZonePolygon | null | undefined): PastureCoordinates | null {
  const positions = boundaryPositions(boundary);
  if (positions.length === 0) return null;
  const [lng, lat] = positions.reduce(([lngSum, latSum], [positionLng, positionLat]) => [lngSum + positionLng, latSum + positionLat], [0, 0]);
  return { lng: lng / positions.length, lat: lat / positions.length };
}

export function pastureMapPosition(pasture: { centroidLat: string | number | null; centroidLng: string | number | null; coordinates?: unknown; boundaryGeojson?: PastureZonePolygon | null }) {
  return pastureMarkerPosition(pasture) ?? pastureBoundaryCentroid(pasture.boundaryGeojson);
}

/** Calculates a closed GeoJSON polygon area on the WGS84 sphere and returns hectares. */
export function polygonAreaHectares(positions: readonly [number, number][]) {
  if (positions.length < 3) return null;
  const earthRadiusMetres = 6_378_137;
  let area = 0;
  for (let index = 0; index < positions.length; index += 1) {
    const [lng1, lat1] = positions[index];
    const [lng2, lat2] = positions[(index + 1) % positions.length];
    const longitudeDelta = (lng2 - lng1) * Math.PI / 180;
    area += longitudeDelta * (2 + Math.sin(lat1 * Math.PI / 180) + Math.sin(lat2 * Math.PI / 180));
  }
  const hectares = Math.abs(area * earthRadiusMetres ** 2 / 2) / 10_000;
  return Number.isFinite(hectares) && hectares > 0 ? hectares : null;
}

export function mapBoundsForPastures(pastures: readonly { centroidLat: string | number | null; centroidLng: string | number | null; coordinates?: unknown; boundaryGeojson?: PastureZonePolygon | null }[]) {
  const positions = pastures.flatMap((pasture) => {
    const boundary = boundaryPositions(pasture.boundaryGeojson);
    if (boundary.length > 0) return boundary.map(([lng, lat]) => ({ lng, lat }));
    const position = pastureMarkerPosition(pasture);
    return position ? [position] : [];
  });
  return mapBoundsForCoordinates(positions);
}

export function osmEmbedUrl(bounds: MapBounds, marker?: PastureCoordinates) {
  const bbox = [bounds.minLng, bounds.minLat, bounds.maxLng, bounds.maxLat].join(',');
  const markerQuery = marker ? `&marker=${encodeURIComponent(`${marker.lat},${marker.lng}`)}` : '';
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik${markerQuery}`;
}

export function osmMapUrl(lat: number, lng: number) {
  return `https://www.openstreetmap.org/?mlat=${encodeURIComponent(lat)}&mlon=${encodeURIComponent(lng)}#map=16/${encodeURIComponent(lat)}/${encodeURIComponent(lng)}`;
}

export function directionsUrl(lat: number, lng: number) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
}
