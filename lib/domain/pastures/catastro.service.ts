import type { PastureZonePolygon } from '@/lib/domain/pastures/pasture-zone.types';

export type PastureCadastreDraft = {
  name: string;
  cadastralReference: string | null;
  province: string | null;
  municipality: string | null;
  polygon: string | null;
  parcel: string | null;
  placeName: string | null;
  areaHectares: string | null;
  centroidLat: number | null;
  centroidLng: number | null;
  boundaryGeojson: PastureZonePolygon | null;
  source: 'catastro';
  officialUrl: string | null;
  warnings: string[];
};

export type PastureCadastreLookupInput = {
  province?: string | null;
  municipality?: string | null;
  cadastralReference?: string | null;
  polygon?: string | null;
  parcel?: string | null;
};

const CATASTRO_BASE = 'https://ovc.catastro.meh.es/ovcservweb/OVCSWLocalizacionRC/OVCCallejero.asmx';
const CATASTRO_COORDS_BASE = 'https://ovc.catastro.meh.es/ovcservweb/OVCSWLocalizacionRC/OVCCoordenadas.asmx';
const CATASTRO_INSPIRE_WFS_BASE = 'https://ovc.catastro.meh.es/INSPIRE/wfsCP.aspx';

function cleanText(value: string | null | undefined) {
  const text = value?.trim();
  return text ? text : null;
}

function normalizeCadastralReference(value: string | null | undefined) {
  const text = cleanText(value)?.replace(/\s+/g, '').toUpperCase();
  return text && text.length >= 14 ? text : null;
}

function normalizeDecimal(value: string | null | undefined) {
  const text = cleanText(value)?.replace(',', '.');
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeAreaHectares(squareMeters: string | null | undefined) {
  const areaSquareMeters = normalizeDecimal(squareMeters);
  if (!areaSquareMeters || areaSquareMeters <= 0) return null;
  return (areaSquareMeters / 10000).toFixed(2);
}

function readTag(xml: string, tag: string) {
  const match = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'));
  return match ? decodeXml(match[1]) : null;
}

function decodeXml(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

function buildUrl(base: string, params: Record<string, string | null | undefined>) {
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) {
    const normalized = cleanText(value);
    if (normalized) url.searchParams.set(key, normalized);
  }
  return url.toString();
}

async function fetchXml(url: string) {
  const response = await fetch(url, {
    headers: {
      accept: 'application/xml,text/xml,*/*',
    },
    next: { revalidate: 60 * 60 * 24 },
  });

  if (!response.ok) {
    throw new Error('catastro_unavailable');
  }

  return response.text();
}

function catastroError(xml: string) {
  return cleanText(readTag(xml, 'des')) ?? cleanText(readTag(xml, 'LiteralError'));
}

function parseParcelXml(xml: string, input: PastureCadastreLookupInput): PastureCadastreDraft {
  const pc1 = cleanText(readTag(xml, 'pc1'));
  const pc2 = cleanText(readTag(xml, 'pc2'));
  const car = cleanText(readTag(xml, 'car'));
  const cc1 = cleanText(readTag(xml, 'cc1'));
  const cc2 = cleanText(readTag(xml, 'cc2'));
  const cadastralReference = normalizeCadastralReference([pc1, pc2, car, cc1, cc2].filter(Boolean).join(''))
    ?? normalizeCadastralReference(input.cadastralReference);
  const province = cleanText(readTag(xml, 'np')) ?? cleanText(input.province);
  const municipality = cleanText(readTag(xml, 'nm')) ?? cleanText(input.municipality);
  const polygon = cleanText(readTag(xml, 'cpo')) ?? cleanText(input.polygon);
  const parcel = cleanText(readTag(xml, 'cpa')) ?? cleanText(input.parcel);
  const placeName = cleanText(readTag(xml, 'ldt')) ?? cleanText(readTag(xml, 'td'));
  const areaHectares = normalizeAreaHectares(readTag(xml, 'sfc'));
  const name = [placeName, polygon && parcel ? `Pol. ${polygon} parc. ${parcel}` : null, cadastralReference]
    .filter(Boolean)
    .join(' · ') || 'Finca de Catastro';

  return {
    name,
    cadastralReference,
    province,
    municipality,
    polygon,
    parcel,
    placeName,
    areaHectares,
    centroidLat: null,
    centroidLng: null,
    boundaryGeojson: null,
    source: 'catastro',
    officialUrl: cadastralReference ? `https://www1.sedecatastro.gob.es/CYCBienInmueble/OVCListaBienes.aspx?rc1=${encodeURIComponent(cadastralReference.slice(0, 7))}&rc2=${encodeURIComponent(cadastralReference.slice(7))}` : null,
    warnings: [],
  };
}

function parseCoordinatesXml(xml: string) {
  return {
    lat: normalizeDecimal(readTag(xml, 'coordY') ?? readTag(xml, 'lat') ?? readTag(xml, 'ycen')),
    lng: normalizeDecimal(readTag(xml, 'coordX') ?? readTag(xml, 'lon') ?? readTag(xml, 'lng') ?? readTag(xml, 'xcen')),
  };
}

function parseGeoJsonGeometry(value: unknown): PastureZonePolygon | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as { type?: unknown; coordinates?: unknown; geometry?: unknown; features?: unknown };
  if (candidate.type === 'Feature' && candidate.geometry) return parseGeoJsonGeometry(candidate.geometry);
  if (candidate.type === 'FeatureCollection' && Array.isArray(candidate.features)) {
    const feature = candidate.features.find((item) => parseGeoJsonGeometry(item));
    return feature ? parseGeoJsonGeometry(feature) : null;
  }
  if (candidate.type === 'Polygon' && Array.isArray(candidate.coordinates)) {
    const rings = candidate.coordinates.map((ring) => Array.isArray(ring)
      ? ring.map((position) => Array.isArray(position) && position.length >= 2 ? [Number(position[0]), Number(position[1])] : null)
      : null);
    if (rings.every((ring) => ring && ring.length >= 3 && ring.every((position) => position && Number.isFinite(position[0]) && Number.isFinite(position[1])))) {
      return { type: 'Polygon', coordinates: rings as [number, number][][] };
    }
  }
  if (candidate.type === 'MultiPolygon' && Array.isArray(candidate.coordinates)) {
    return parseGeoJsonGeometry({ type: 'Polygon', coordinates: candidate.coordinates[0] });
  }
  return null;
}

function coordinatePair(first: number, second: number): [number, number] {
  // GML 3 may use EPSG:4326 latitude/longitude axis order. Catastro usually
  // returns longitude/latitude, so only flip the recognizable Spanish form.
  if (first >= 35 && first <= 45 && second >= -10 && second <= 5) return [second, first];
  return [first, second];
}

function parsePosList(value: string) {
  const numbers = value.trim().split(/[\s,;]+/).map(Number).filter(Number.isFinite);
  if (numbers.length < 6) return null;
  const positions: [number, number][] = [];
  for (let index = 0; index + 1 < numbers.length; index += 2) {
    positions.push(coordinatePair(numbers[index], numbers[index + 1]));
  }
  if (positions.length < 3) return null;
  const first = positions[0];
  const last = positions.at(-1)!;
  if (first[0] !== last[0] || first[1] !== last[1]) positions.push([...first]);
  return positions;
}

/** Parse the Polygon/Feature geometry returned by the public INSPIRE WFS. */
export function parseCadastreBoundary(payload: string): PastureZonePolygon | null {
  try {
    const geometry = parseGeoJsonGeometry(JSON.parse(payload));
    if (geometry) return geometry;
  } catch {
    // The default WFS response is GML; continue with the XML parser.
  }

  const posLists = [...payload.matchAll(/<(?:[\w-]+:)?posList(?:\s[^>]*)?>([\s\S]*?)<\/(?:[\w-]+:)?posList>/gi)]
    .map((match) => parsePosList(decodeXml(match[1])))
    .filter((ring): ring is [number, number][] => Boolean(ring));
  if (posLists.length === 0) return null;
  return { type: 'Polygon', coordinates: posLists };
}

export function encodePastureCadastreDraft(draft: PastureCadastreDraft) {
  return Buffer.from(JSON.stringify(draft), 'utf8').toString('base64url');
}

export function decodePastureCadastreDraft(value: string | null | undefined) {
  if (!value) return null;
  try {
    return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as PastureCadastreDraft;
  } catch {
    return null;
  }
}

export async function lookupPastureInCadastre(input: PastureCadastreLookupInput): Promise<PastureCadastreDraft> {
  const province = cleanText(input.province);
  const municipality = cleanText(input.municipality);
  const cadastralReference = normalizeCadastralReference(input.cadastralReference);
  const polygon = cleanText(input.polygon);
  const parcel = cleanText(input.parcel);

  if (!province || !municipality) throw new Error('catastro_location_required');
  if (!cadastralReference && (!polygon || !parcel)) throw new Error('catastro_reference_required');

  const detailUrl = cadastralReference
    ? buildUrl(`${CATASTRO_BASE}/Consulta_DNPRC`, { Provincia: province, Municipio: municipality, RC: cadastralReference })
    : buildUrl(`${CATASTRO_BASE}/Consulta_DNPPP`, { Provincia: province, Municipio: municipality, Poligono: polygon, Parcela: parcel });
  const detailXml = await fetchXml(detailUrl);
  const detailError = catastroError(detailXml);
  if (detailError) throw new Error('catastro_not_found');

  const draft = parseParcelXml(detailXml, input);

  if (draft.cadastralReference) {
    try {
      const coordUrl = buildUrl(`${CATASTRO_COORDS_BASE}/Consulta_CPMRC`, {
        Provincia: province,
        Municipio: municipality,
        SRS: 'EPSG:4326',
        RC: draft.cadastralReference.slice(0, 14),
      });
      const coordXml = await fetchXml(coordUrl);
      const coordError = catastroError(coordXml);
      if (!coordError) {
        const coords = parseCoordinatesXml(coordXml);
        draft.centroidLat = coords.lat;
        draft.centroidLng = coords.lng;
      }
    } catch {
      draft.warnings.push('No se pudo obtener el centroide de Catastro.');
    }
  }

  if (draft.cadastralReference) {
    try {
      const boundaryUrl = buildUrl(CATASTRO_INSPIRE_WFS_BASE, {
        service: 'wfs',
        version: '2',
        request: 'getfeature',
        STOREDQUERIE_ID: 'GetParcel',
        refcat: draft.cadastralReference,
        srsname: 'EPSG:4326',
      });
      const boundaryXml = await fetchXml(boundaryUrl);
      const boundary = parseCadastreBoundary(boundaryXml);
      if (boundary) draft.boundaryGeojson = boundary;
      else draft.warnings.push('Catastro no devolvió un perímetro vectorial utilizable.');
    } catch {
      draft.warnings.push('No se pudo obtener el perímetro oficial de Catastro.');
    }
  }

  return draft;
}
