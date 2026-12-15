import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import type {
  AssignPastureLotInput,
  CreatePastureInput,
  Pasture,
  PastureQuickStatus,
  PastureRotation,
} from '@/lib/domain/pastures/pasture.types';
import type { PastureZonePolygon } from '@/lib/domain/pastures/pasture-zone.types';
import { validatePastureZonePolygon } from '@/lib/domain/pastures/pasture-zone-geometry';
import { pastureBoundaryCentroid } from '@/lib/domain/pastures/pasture-map';
import { createClient } from '@/lib/supabase/server';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type PastureRow = {
  id: string;
  farm_id: string;
  name: string;
  area_hectares: string | number | null;
  coordinates: Record<string, unknown> | null;
  boundary_geojson: PastureZonePolygon | null;
  cadastral_reference: string | null;
  province: string | null;
  municipality: string | null;
  polygon: string | null;
  parcel: string | null;
  place_name: string | null;
  centroid_lat: string | number | null;
  centroid_lng: string | number | null;
  source: 'manual' | 'catastro' | 'sigpac';
  access_notes: string | null;
  water_notes: string | null;
  fencing_status: Pasture['fencingStatus'];
  pasture_status: Pasture['pastureStatus'];
  last_reviewed_at: string | null;
  current_lot_id: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  lots?: { name: string | null } | { name: string | null }[] | null;
};

type PastureRotationRow = {
  id: string;
  farm_id: string;
  pasture_id: string;
  lot_id: string;
  start_date: string;
  end_date: string | null;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  lots?: { name: string | null } | { name: string | null }[] | null;
};

function normalizeOptionalText(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function normalizeName(value: string) {
  const normalized = normalizeOptionalText(value);
  if (!normalized) throw new Error('pasture_name_required');
  return normalized;
}

function normalizeArea(value: string | null | undefined) {
  const normalized = normalizeOptionalText(value?.replace(',', '.'));
  if (!normalized) return null;
  const area = Number(normalized);
  if (!Number.isFinite(area) || area <= 0) throw new Error('pasture_area_invalid');
  return area.toFixed(2);
}

function normalizeCoordinate(value: string | null | undefined, min: number, max: number) {
  const normalized = normalizeOptionalText(value?.replace(',', '.'));
  if (!normalized) return null;
  const coordinate = Number(normalized);
  if (!Number.isFinite(coordinate) || coordinate < min || coordinate > max) return null;
  return coordinate.toFixed(7);
}

function normalizeSource(value: CreatePastureInput['source']) {
  return value && ['manual', 'catastro', 'sigpac'].includes(value) ? value : 'manual';
}

function normalizeFencingStatus(value: CreatePastureInput['fencingStatus']) {
  return value && ['unknown', 'good', 'needs_review', 'poor'].includes(value) ? value : null;
}

function normalizePastureStatus(value: CreatePastureInput['pastureStatus']) {
  return value && ['unknown', 'available', 'grazing', 'resting', 'needs_work'].includes(value) ? value : null;
}

function normalizeQuickPastureStatus(value: string): PastureQuickStatus {
  if (!['available', 'grazing', 'resting'].includes(value)) throw new Error('pasture_status_invalid');
  return value as PastureQuickStatus;
}

function normalizeDate(value: string | null | undefined) {
  const normalized = normalizeOptionalText(value);
  if (!normalized || !/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw new Error('pasture_date_invalid');
  }
  return normalized;
}

function relationName(value: PastureRow['lots'] | PastureRotationRow['lots']) {
  const relation = Array.isArray(value) ? value[0] : value;
  return relation?.name ?? null;
}

function daysSince(value: string | null) {
  if (!value) return null;
  const start = new Date(`${value}T00:00:00`);
  const days = Math.ceil((Date.now() - start.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, days);
}

async function getAuthenticatedUser(supabase: SupabaseClient) {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) throw new Error(error.message);
  if (!user) throw new Error('Authentication required');
  return user;
}

function mapRotation(row: PastureRotationRow): PastureRotation {
  return {
    id: row.id,
    farmId: row.farm_id,
    pastureId: row.pasture_id,
    lotId: row.lot_id,
    lotName: relationName(row.lots),
    startDate: row.start_date,
    endDate: row.end_date,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPasture(row: PastureRow, activeRotation?: PastureRotation): Pasture {
  let calculatedArea: number | null = null;
  if (row.boundary_geojson) {
    try { calculatedArea = validatePastureZonePolygon(row.boundary_geojson).areaHa; } catch { /* Legacy geometry remains available for correction. */ }
  }
  return {
    id: row.id,
    farmId: row.farm_id,
    name: row.name,
    areaHectares: row.area_hectares == null ? calculatedArea == null ? null : String(calculatedArea) : String(row.area_hectares),
    coordinates: row.coordinates,
    boundaryGeojson: row.boundary_geojson,
    cadastralReference: row.cadastral_reference,
    province: row.province,
    municipality: row.municipality,
    polygon: row.polygon,
    parcel: row.parcel,
    placeName: row.place_name,
    centroidLat: row.centroid_lat == null ? null : String(row.centroid_lat),
    centroidLng: row.centroid_lng == null ? null : String(row.centroid_lng),
    source: row.source ?? 'manual',
    accessNotes: row.access_notes,
    waterNotes: row.water_notes,
    fencingStatus: row.fencing_status,
    pastureStatus: row.pasture_status,
    lastReviewedAt: row.last_reviewed_at,
    currentLotId: row.current_lot_id,
    currentLotName: relationName(row.lots),
    notes: row.notes,
    currentGrazingDays: activeRotation ? daysSince(activeRotation.startDate) : null,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getPasturesForFarm(farmId: string, customClient?: SupabaseClient) {
  const supabase = customClient ?? await createClient();
  const [pasturesResult, rotations] = await Promise.all([
    supabase
      .from('pastures')
      .select('id,farm_id,name,area_hectares,coordinates,boundary_geojson,cadastral_reference,province,municipality,polygon,parcel,place_name,centroid_lat,centroid_lng,source,access_notes,water_notes,fencing_status,pasture_status,last_reviewed_at,current_lot_id,notes,created_by,created_at,updated_at,lots(name)')
      .eq('farm_id', farmId)
      .order('created_at', { ascending: false }),
    getPastureRotationsForFarm(farmId, customClient),
  ]);

  if (pasturesResult.error) throw new Error(pasturesResult.error.message);

  const activeRotationByPasture = new Map(
    rotations
      .filter((rotation) => rotation.endDate === null)
      .map((rotation) => [rotation.pastureId, rotation]),
  );

  return ((pasturesResult.data ?? []) as PastureRow[]).map((pasture) =>
    mapPasture(pasture, activeRotationByPasture.get(pasture.id)),
  );
}

export async function getPastureRotationsForFarm(farmId: string, customClient?: SupabaseClient) {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('pasture_rotations')
    .select('id,farm_id,pasture_id,lot_id,start_date,end_date,notes,created_by,created_at,updated_at,lots(name)')
    .eq('farm_id', farmId)
    .order('start_date', { ascending: false });

  if (error) throw new Error(error.message);
  return ((data ?? []) as PastureRotationRow[]).map(mapRotation);
}

export async function createPastureForFarm(input: CreatePastureInput) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const name = normalizeName(input.name);
  const areaHectares = normalizeArea(input.areaHectares) ?? (input.boundaryGeojson ? String(validatePastureZonePolygon(input.boundaryGeojson).areaHa) : null);
  const centroidLat = normalizeCoordinate(input.centroidLat, -90, 90);
  const centroidLng = normalizeCoordinate(input.centroidLng, -180, 180);
  const boundaryGeojson = input.boundaryGeojson
    ? validatePastureZonePolygon(input.boundaryGeojson).polygon
    : null;

  const { data, error } = await supabase
    .from('pastures')
    .insert({
      farm_id: input.farmId,
      name,
      area_hectares: areaHectares,
      coordinates: centroidLat && centroidLng ? { type: 'Point', coordinates: [Number(centroidLng), Number(centroidLat)] } : null,
      boundary_geojson: boundaryGeojson,
      cadastral_reference: normalizeOptionalText(input.cadastralReference)?.replace(/\s+/g, '').toUpperCase() ?? null,
      province: normalizeOptionalText(input.province),
      municipality: normalizeOptionalText(input.municipality),
      polygon: normalizeOptionalText(input.polygon),
      parcel: normalizeOptionalText(input.parcel),
      place_name: normalizeOptionalText(input.placeName),
      centroid_lat: centroidLat,
      centroid_lng: centroidLng,
      source: normalizeSource(input.source),
      access_notes: normalizeOptionalText(input.accessNotes),
      water_notes: normalizeOptionalText(input.waterNotes),
      fencing_status: normalizeFencingStatus(input.fencingStatus),
      pasture_status: normalizePastureStatus(input.pastureStatus),
      last_reviewed_at: input.lastReviewedAt ?? null,
      notes: normalizeOptionalText(input.notes),
      created_by: user.id,
    })
    .select('id,farm_id,name,area_hectares,coordinates,boundary_geojson,cadastral_reference,province,municipality,polygon,parcel,place_name,centroid_lat,centroid_lng,source,access_notes,water_notes,fencing_status,pasture_status,last_reviewed_at,current_lot_id,notes,created_by,created_at,updated_at')
    .single();

  if (error) {
    if (error.code === '23505') throw new Error('pasture_duplicate');
    throw new Error(error.message);
  }

  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: user.id,
    action: 'pasture.created',
    entityType: 'pasture',
    entityId: (data as PastureRow).id,
    metadata: { name, source: normalizeSource(input.source), cadastralReference: input.cadastralReference ?? null },
  });

  return mapPasture(data as PastureRow);
}

export async function updatePastureSurfaceForFarm(input: { farmId: string; pastureId: string; areaHectares: string | null | undefined; boundaryGeojson: PastureZonePolygon | null; automaticArea: boolean }) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const geometry = input.boundaryGeojson ? validatePastureZonePolygon(input.boundaryGeojson) : null;
  const centroid = geometry ? pastureBoundaryCentroid(geometry.polygon) : null;
  const area = input.automaticArea && geometry ? String(geometry.areaHa) : normalizeArea(input.areaHectares);
  if (!area) throw new Error('pasture_area_invalid');
  const { data, error } = await supabase.from('pastures')
    .update({ area_hectares: area, ...(geometry ? { boundary_geojson: geometry.polygon } : {}), ...(centroid ? { centroid_lat: centroid.lat, centroid_lng: centroid.lng, coordinates: { type: 'Point', coordinates: [centroid.lng, centroid.lat] } } : {}) })
    .eq('farm_id', input.farmId).eq('id', input.pastureId).select('id').single();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('pasture_not_found');
  await recordAuditEvent({ farmId: input.farmId, actorUserId: user.id, action: 'pasture.surface_updated', entityType: 'pasture', entityId: input.pastureId, metadata: { areaHectares: area, boundaryUpdated: Boolean(geometry) } });
}

export async function updatePastureStatusForFarm(input: { farmId: string; pastureId: string; pastureStatus: string }) {
  const pastureStatus = normalizeQuickPastureStatus(input.pastureStatus);
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data, error } = await supabase
    .from('pastures')
    .update({ pasture_status: pastureStatus })
    .eq('farm_id', input.farmId)
    .eq('id', input.pastureId)
    .select('id,pasture_status')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error('pasture_not_found');

  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: user.id,
    action: 'pasture.status_updated',
    entityType: 'pasture',
    entityId: input.pastureId,
    metadata: { pastureStatus },
  });

  return pastureStatus;
}

export async function deletePastureForFarm(input: { farmId: string; pastureId: string }) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data, error } = await supabase
    .from('pastures')
    .delete()
    .eq('id', input.pastureId)
    .eq('farm_id', input.farmId)
    .select('id,name')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error('pasture_not_found');

  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: user.id,
    action: 'pasture.deleted',
    entityType: 'pasture',
    entityId: input.pastureId,
    metadata: { name: (data as { name: string }).name },
  });
}

export async function assignLotToPasture(input: AssignPastureLotInput) {
  const supabase = await createClient();
  await getAuthenticatedUser(supabase);
  const { data, error } = await supabase.rpc('assign_lot_to_pasture_atomic', {
    p_farm_id: input.farmId,
    p_pasture_id: input.pastureId,
    p_lot_id: input.lotId,
    p_start_date: normalizeDate(input.startDate),
    p_notes: normalizeOptionalText(input.notes),
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('pasture_rotation_result_missing');
  return mapRotation(data as PastureRotationRow);
}
