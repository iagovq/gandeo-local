import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { createClient } from '@/lib/supabase/server';
import { validatePastureZonePolygon } from '@/lib/domain/pastures/pasture-zone-geometry';
import type {
  CreatePastureZoneInput,
  PastureZone,
  PastureZoneKind,
  PastureZonePolygon,
  UpdatePastureZoneInput,
} from '@/lib/domain/pastures/pasture-zone.types';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type PastureZoneRow = {
  id: string;
  farm_id: string;
  pasture_id: string;
  name: string;
  kind: PastureZoneKind;
  boundary_geojson: PastureZonePolygon;
  area_ha: string | number;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type PastureBoundaryRow = {
  id: string;
  farm_id: string;
  cadastral_reference: string | null;
  boundary_geojson: PastureZonePolygon | null;
};

const zoneKinds: PastureZoneKind[] = ['grazing', 'regeneration', 'reserve', 'other'];
const zoneSelect = 'id,farm_id,pasture_id,name,kind,boundary_geojson,area_ha,notes,created_by,created_at,updated_at';

export type CreatePastureZonesBatchInput = {
  farmId: string;
  pastureId: string;
  zones: Array<Pick<CreatePastureZoneInput, 'name' | 'kind' | 'boundaryGeojson' | 'notes'>>;
};

function text(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized || null;
}

function zoneName(value: string) {
  const normalized = text(value);
  if (!normalized) throw new Error('pasture_zone_name_required');
  if (normalized.length > 120) throw new Error('pasture_zone_name_too_long');
  return normalized;
}

function zoneKind(value: PastureZoneKind) {
  if (!zoneKinds.includes(value)) throw new Error('pasture_zone_kind_invalid');
  return value;
}

async function getAuthenticatedUser(supabase: SupabaseClient) {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw new Error(error.message);
  if (!data.user) throw new Error('Authentication required');
  return data.user;
}

function mapZone(row: PastureZoneRow): PastureZone {
  return {
    id: row.id,
    farmId: row.farm_id,
    pastureId: row.pasture_id,
    name: row.name,
    kind: row.kind,
    boundaryGeojson: row.boundary_geojson,
    areaHa: Number(row.area_ha),
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getPastureBoundary(supabase: SupabaseClient, farmId: string, pastureId: string) {
  const { data, error } = await supabase
    .from('pastures')
    .select('id,farm_id,cadastral_reference,boundary_geojson')
    .eq('id', pastureId)
    .eq('farm_id', farmId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error('pasture_not_found');
  const pasture = data as PastureBoundaryRow;
  if (pasture.boundary_geojson) return pasture.boundary_geojson;
  if (!pasture.cadastral_reference) return null;

  const cadastral = await supabase
    .from('cadastral_parcels')
    .select('boundary_geojson')
    .eq('farm_id', farmId)
    .eq('cadastral_reference', pasture.cadastral_reference)
    .maybeSingle();
  if (cadastral.error) throw new Error(cadastral.error.message);
  return (cadastral.data as { boundary_geojson?: PastureZonePolygon | null } | null)?.boundary_geojson ?? null;
}

export async function getPastureZonesForFarm(farmId: string, pastureId?: string, customClient?: SupabaseClient) {
  const supabase = customClient ?? await createClient();
  let query = supabase
    .from('pasture_zones')
    .select(zoneSelect)
    .eq('farm_id', farmId)
    .order('created_at', { ascending: true });
  if (pastureId) query = query.eq('pasture_id', pastureId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return ((data ?? []) as PastureZoneRow[]).map(mapZone);
}

async function insertZone(input: CreatePastureZoneInput, supabase: SupabaseClient, userId: string) {
  const boundary = await getPastureBoundary(supabase, input.farmId, input.pastureId);
  const geometry = validatePastureZonePolygon(input.boundaryGeojson, boundary);
  const name = zoneName(input.name);
  const kind = zoneKind(input.kind);
  const { data, error } = await supabase
    .from('pasture_zones')
    .insert({
      farm_id: input.farmId,
      pasture_id: input.pastureId,
      name,
      kind,
      boundary_geojson: geometry.polygon,
      area_ha: geometry.areaHa,
      notes: text(input.notes),
      created_by: userId,
    })
    .select(zoneSelect)
    .single();

  if (error) {
    if (error.code === '23505') throw new Error('pasture_zone_duplicate');
    throw new Error(error.message);
  }
  if (!data) throw new Error('pasture_zone_create_failed');
  return { row: data as PastureZoneRow, geometry };
}

export async function createPastureZoneForFarm(input: CreatePastureZoneInput) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { row } = await insertZone(input, supabase, user.id);

  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: user.id,
    action: 'pasture_zone.created',
    entityType: 'pasture_zone',
    entityId: row.id,
    metadata: { pastureId: input.pastureId, kind: row.kind, areaHa: row.area_ha },
  });
  return mapZone(row);
}

export async function createPastureZonesBatchForFarm(input: CreatePastureZonesBatchInput) {
  if (input.zones.length < 2 || input.zones.length > 12) throw new Error('pasture_zone_batch_invalid');
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const boundary = await getPastureBoundary(supabase, input.farmId, input.pastureId);
  const prepared = input.zones.map((zone) => {
    const geometry = validatePastureZonePolygon(zone.boundaryGeojson, boundary);
    return {
      farm_id: input.farmId,
      pasture_id: input.pastureId,
      name: zoneName(zone.name),
      kind: zoneKind(zone.kind),
      boundary_geojson: geometry.polygon,
      area_ha: geometry.areaHa,
      notes: text(zone.notes),
      created_by: user.id,
    };
  });
  const { data, error } = await supabase
    .from('pasture_zones')
    .insert(prepared)
    .select(zoneSelect);
  if (error) {
    if (error.code === '23505') throw new Error('pasture_zone_duplicate');
    throw new Error(error.message);
  }
  const rows = (data ?? []) as PastureZoneRow[];
  if (rows.length !== prepared.length) throw new Error('pasture_zone_create_failed');
  for (const row of rows) {
    await recordAuditEvent({
      farmId: input.farmId,
      actorUserId: user.id,
      action: 'pasture_zone.created',
      entityType: 'pasture_zone',
      entityId: row.id,
      metadata: { pastureId: input.pastureId, kind: row.kind, areaHa: row.area_ha, batch: true },
    });
  }
  return rows.map(mapZone);
}

export async function updatePastureZoneForFarm(input: UpdatePastureZoneInput) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const boundary = await getPastureBoundary(supabase, input.farmId, input.pastureId);
  const geometry = validatePastureZonePolygon(input.boundaryGeojson, boundary);
  const name = zoneName(input.name);
  const kind = zoneKind(input.kind);
  const { data, error } = await supabase
    .from('pasture_zones')
    .update({ name, kind, boundary_geojson: geometry.polygon, area_ha: geometry.areaHa, notes: text(input.notes) })
    .eq('id', input.zoneId)
    .eq('farm_id', input.farmId)
    .eq('pasture_id', input.pastureId)
    .select(zoneSelect)
    .maybeSingle();

  if (error) {
    if (error.code === '23505') throw new Error('pasture_zone_duplicate');
    throw new Error(error.message);
  }
  if (!data) throw new Error('pasture_zone_not_found');
  const row = data as PastureZoneRow;
  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: user.id,
    action: 'pasture_zone.updated',
    entityType: 'pasture_zone',
    entityId: row.id,
    metadata: { pastureId: input.pastureId, kind: row.kind, areaHa: row.area_ha },
  });
  return mapZone(row);
}

export async function deletePastureZoneForFarm(input: { farmId: string; pastureId: string; zoneId: string }) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data, error } = await supabase
    .from('pasture_zones')
    .delete()
    .eq('id', input.zoneId)
    .eq('farm_id', input.farmId)
    .eq('pasture_id', input.pastureId)
    .select('id')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error('pasture_zone_not_found');
  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: user.id,
    action: 'pasture_zone.deleted',
    entityType: 'pasture_zone',
    entityId: input.zoneId,
    metadata: { pastureId: input.pastureId },
  });
}
