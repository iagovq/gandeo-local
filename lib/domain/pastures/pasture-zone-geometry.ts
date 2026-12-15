import type { GeoJsonPosition, PastureZonePolygon } from '@/lib/domain/pastures/pasture-zone.types';

type UnknownPolygon = { type?: unknown; coordinates?: unknown };
type Point = { x: number; y: number };

const EARTH_RADIUS_METERS = 6_378_137;
const EPSILON = 1e-10;

function invalidGeometry(): never {
  throw new Error('pasture_zone_geometry_invalid');
}

function isPosition(value: unknown): value is GeoJsonPosition {
  return Array.isArray(value)
    && value.length >= 2
    && typeof value[0] === 'number'
    && typeof value[1] === 'number'
    && Number.isFinite(value[0])
    && Number.isFinite(value[1]);
}

function samePosition(left: GeoJsonPosition, right: GeoJsonPosition) {
  return Math.abs(left[0] - right[0]) < EPSILON && Math.abs(left[1] - right[1]) < EPSILON;
}

function normalizeRing(value: unknown): GeoJsonPosition[] {
  if (!Array.isArray(value) || value.length < 3 || value.some((position) => !isPosition(position))) {
    return invalidGeometry();
  }

  const ring = value.map((position) => [Number(position[0]), Number(position[1])] as GeoJsonPosition);
  if (!samePosition(ring[0], ring.at(-1)!)) ring.push([...ring[0]] as GeoJsonPosition);
  if (ring.length < 4 || new Set(ring.slice(0, -1).map(([lng, lat]) => `${lng}:${lat}`)).size < 3) {
    return invalidGeometry();
  }

  for (const [lng, lat] of ring) {
    if (lng < -180 || lng > 180 || lat < -90 || lat > 90) invalidGeometry();
  }

  return ring;
}

function orientation(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function onSegment(a: Point, b: Point, point: Point) {
  return Math.abs(orientation(a, b, point)) <= EPSILON
    && point.x >= Math.min(a.x, b.x) - EPSILON
    && point.x <= Math.max(a.x, b.x) + EPSILON
    && point.y >= Math.min(a.y, b.y) - EPSILON
    && point.y <= Math.max(a.y, b.y) + EPSILON;
}

function segmentsIntersect(a: Point, b: Point, c: Point, d: Point) {
  const first = orientation(a, b, c);
  const second = orientation(a, b, d);
  const third = orientation(c, d, a);
  const fourth = orientation(c, d, b);

  if (((first > EPSILON && second < -EPSILON) || (first < -EPSILON && second > EPSILON))
    && ((third > EPSILON && fourth < -EPSILON) || (third < -EPSILON && fourth > EPSILON))) {
    return true;
  }

  return (Math.abs(first) <= EPSILON && onSegment(a, b, c))
    || (Math.abs(second) <= EPSILON && onSegment(a, b, d))
    || (Math.abs(third) <= EPSILON && onSegment(c, d, a))
    || (Math.abs(fourth) <= EPSILON && onSegment(c, d, b));
}

function validateRing(ring: GeoJsonPosition[]) {
  const segments = ring.slice(0, -1).map((position, index) => ({
    start: { x: position[0], y: position[1] },
    end: { x: ring[index + 1][0], y: ring[index + 1][1] },
  }));

  for (let firstIndex = 0; firstIndex < segments.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < segments.length; secondIndex += 1) {
      if (secondIndex === firstIndex + 1 || (firstIndex === 0 && secondIndex === segments.length - 1)) continue;
      const first = segments[firstIndex];
      const second = segments[secondIndex];
      if (segmentsIntersect(first.start, first.end, second.start, second.end)) invalidGeometry();
    }
  }
}

function pointInRing(point: GeoJsonPosition, ring: GeoJsonPosition[]) {
  let inside = false;
  const target = { x: point[0], y: point[1] };

  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
    const current = { x: ring[index][0], y: ring[index][1] };
    const prior = { x: ring[previous][0], y: ring[previous][1] };
    if (onSegment(prior, current, target)) return true;
    const crosses = ((current.y > target.y) !== (prior.y > target.y))
      && target.x < ((prior.x - current.x) * (target.y - current.y)) / (prior.y - current.y) + current.x;
    if (crosses) inside = !inside;
  }

  return inside;
}

function pointInPolygon(point: GeoJsonPosition, polygon: PastureZonePolygon) {
  if (!pointInRing(point, polygon.coordinates[0])) return false;
  return polygon.coordinates.slice(1).every((hole) => !pointInRing(point, hole));
}

export function isPointInsidePasturePolygon(point: GeoJsonPosition, polygon: PastureZonePolygon) {
  return pointInPolygon(point, toPolygon(polygon));
}

function projectedArea(ring: GeoJsonPosition[], originLatitude: number) {
  const latitudeScale = Math.cos((originLatitude * Math.PI) / 180);
  const projected = ring.map(([lng, lat]) => ({
    x: (lng * Math.PI / 180) * latitudeScale,
    y: lat * Math.PI / 180,
  }));
  let area = 0;
  for (let index = 0; index < projected.length - 1; index += 1) {
    area += projected[index].x * projected[index + 1].y - projected[index + 1].x * projected[index].y;
  }
  return Math.abs(area) * EARTH_RADIUS_METERS ** 2 / 2;
}

function toPolygon(value: unknown): PastureZonePolygon {
  const polygon = value as UnknownPolygon;
  if (polygon?.type !== 'Polygon' || !Array.isArray(polygon.coordinates) || polygon.coordinates.length === 0) {
    return invalidGeometry();
  }
  const coordinates = polygon.coordinates.map(normalizeRing);
  coordinates.forEach(validateRing);
  const uniquePositions = coordinates.flatMap((ring) => ring.slice(0, -1));
  if (uniquePositions.length < 3) return invalidGeometry();
  return { type: 'Polygon', coordinates };
}

type SplitOrientation = 'horizontal' | 'vertical' | 'longest';

function outerRing(polygon: PastureZonePolygon) {
  return polygon.coordinates[0].slice(0, -1);
}

function axisValue(position: GeoJsonPosition, orientation: Exclude<SplitOrientation, 'longest'>) {
  return orientation === 'horizontal' ? position[1] : position[0];
}

function clipRingByValue(ring: GeoJsonPosition[], value: number, orientation: Exclude<SplitOrientation, 'longest'>, keepGreater: boolean) {
  const output: GeoJsonPosition[] = [];
  const inside = (position: GeoJsonPosition) => keepGreater
    ? axisValue(position, orientation) >= value - EPSILON
    : axisValue(position, orientation) <= value + EPSILON;
  const intersection = (start: GeoJsonPosition, end: GeoJsonPosition) => {
    const startValue = axisValue(start, orientation);
    const endValue = axisValue(end, orientation);
    const ratio = Math.abs(endValue - startValue) < EPSILON ? 0 : (value - startValue) / (endValue - startValue);
    return [start[0] + (end[0] - start[0]) * ratio, start[1] + (end[1] - start[1]) * ratio] as GeoJsonPosition;
  };

  for (let index = 0; index < ring.length; index += 1) {
    const start = ring[index];
    const end = ring[(index + 1) % ring.length];
    const startInside = inside(start);
    const endInside = inside(end);
    if (startInside && endInside) output.push(end);
    else if (startInside && !endInside) output.push(intersection(start, end));
    else if (!startInside && endInside) output.push(intersection(start, end), end);
  }
  return output;
}

function polygonFromRing(ring: GeoJsonPosition[]) {
  if (ring.length < 3) return null;
  const closed = [...ring, ring[0]];
  try {
    return validatePastureZonePolygon({ type: 'Polygon', coordinates: [closed] }).polygon;
  } catch {
    return null;
  }
}

/** Create equal-area-ish visual strips by clipping a parcel at evenly spaced axes. */
export function splitPolygonIntoStrips(parcelBoundary: PastureZonePolygon, count: number, requestedOrientation: SplitOrientation = 'longest') {
  const parcel = toPolygon(parcelBoundary);
  if (!Number.isInteger(count) || count < 2 || count > 12) return [];
  const ring = outerRing(parcel);
  const minLng = Math.min(...ring.map(([lng]) => lng));
  const maxLng = Math.max(...ring.map(([lng]) => lng));
  const minLat = Math.min(...ring.map(([, lat]) => lat));
  const maxLat = Math.max(...ring.map(([, lat]) => lat));
  const latitude = ring.reduce((sum, [, lat]) => sum + lat, 0) / ring.length;
  const requested = requestedOrientation === 'longest'
    ? (Math.abs(maxLng - minLng) * Math.cos((latitude * Math.PI) / 180) >= Math.abs(maxLat - minLat) ? 'vertical' : 'horizontal')
    : requestedOrientation;
  const min = requested === 'horizontal' ? minLat : minLng;
  const max = requested === 'horizontal' ? maxLat : maxLng;
  const result: PastureZonePolygon[] = [];
  for (let index = 0; index < count; index += 1) {
    const lower = min + ((max - min) * index) / count;
    const upper = min + ((max - min) * (index + 1)) / count;
    const lowerRing = clipRingByValue(ring, lower, requested, true);
    const strip = clipRingByValue(lowerRing, upper, requested, false);
    const polygon = polygonFromRing(strip);
    if (polygon) result.push(polygon);
  }
  return result;
}

/** Split a parcel with an infinite straight line drawn between two field points. */
export function splitPolygonByFence(parcelBoundary: PastureZonePolygon, start: GeoJsonPosition, end: GeoJsonPosition) {
  const parcel = toPolygon(parcelBoundary);
  const ring = outerRing(parcel);
  if (samePosition(start, end)) return [];
  const side = (position: GeoJsonPosition) => (end[0] - start[0]) * (position[1] - start[1]) - (end[1] - start[1]) * (position[0] - start[0]);
  const clipBySide = (keepPositive: boolean) => {
    const output: GeoJsonPosition[] = [];
    const inside = (position: GeoJsonPosition) => keepPositive ? side(position) >= -EPSILON : side(position) <= EPSILON;
    const intersection = (first: GeoJsonPosition, second: GeoJsonPosition) => {
      const firstSide = side(first);
      const secondSide = side(second);
      const ratio = Math.abs(secondSide - firstSide) < EPSILON ? 0 : -firstSide / (secondSide - firstSide);
      return [first[0] + (second[0] - first[0]) * ratio, first[1] + (second[1] - first[1]) * ratio] as GeoJsonPosition;
    };
    for (let index = 0; index < ring.length; index += 1) {
      const first = ring[index];
      const second = ring[(index + 1) % ring.length];
      const firstInside = inside(first);
      const secondInside = inside(second);
      if (firstInside && secondInside) output.push(second);
      else if (firstInside && !secondInside) output.push(intersection(first, second));
      else if (!firstInside && secondInside) output.push(intersection(first, second), second);
    }
    return polygonFromRing(output);
  };
  const first = clipBySide(true);
  const second = clipBySide(false);
  return first && second ? [first, second] : [];
}

function assertInsideParcel(zone: PastureZonePolygon, parcelBoundary: PastureZonePolygon | null | undefined) {
  if (!parcelBoundary) return;
  let parcel: PastureZonePolygon;
  try {
    parcel = toPolygon(parcelBoundary);
  } catch {
    throw new Error('pasture_zone_parcel_geometry_invalid');
  }
  for (const point of zone.coordinates[0].slice(0, -1)) {
    if (!pointInPolygon(point, parcel)) throw new Error('pasture_zone_outside_parcel');
  }
}

export function validatePastureZonePolygon(
  polygon: PastureZonePolygon,
  parcelBoundary?: PastureZonePolygon | null,
) {
  const normalized = toPolygon(polygon);
  assertInsideParcel(normalized, parcelBoundary);
  const latitude = normalized.coordinates[0].reduce((sum, [, lat]) => sum + lat, 0) / normalized.coordinates[0].length;
  const outerArea = projectedArea(normalized.coordinates[0], latitude);
  const holesArea = normalized.coordinates.slice(1).reduce((sum, ring) => sum + projectedArea(ring, latitude), 0);
  const areaHa = (outerArea - holesArea) / 10_000;
  if (!Number.isFinite(areaHa) || areaHa <= 0) invalidGeometry();
  return { polygon: normalized, areaHa: Number(areaHa.toFixed(4)) };
}
