import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { validateCuadernoActivityInput, type CuadernoActivityInput } from '@/lib/domain/cuaderno/cuaderno-activity';
import { cleanupPreparedFieldEvidence, prepareFieldEvidenceAssets } from '@/lib/domain/evidence/evidence.service';
import { createClient } from '@/lib/supabase/server';
import { selectAllPages } from '@/lib/supabase/select-all-pages';
import type {
  CreateCuadernoActivityInput,
  CreateGrazingOccupationInput,
  CreateMowingActivityInput,
  CreateOperationalUnitInput,
  CreatePastureSectorInput,
  FieldActivity,
  GrazingOccupation,
  OperationalUnit,
  OperationalUnitPastureLink,
  PastureSector,
} from '@/lib/domain/operations/operations.types';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

function text(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized || null;
}

function positiveNumber(value: string | null | undefined, code: string) {
  const normalized = text(value)?.replace(',', '.');
  if (!normalized) return null;
  const number = Number(normalized);
  if (!Number.isFinite(number) || number <= 0) throw new Error(code);
  return number.toFixed(2);
}

function coordinate(value: string | null | undefined, min: number, max: number) {
  const normalized = text(value)?.replace(',', '.');
  if (!normalized) return null;
  const number = Number(normalized);
  return Number.isFinite(number) && number >= min && number <= max ? number.toFixed(7) : null;
}

function date(value: string | null | undefined, code: string) {
  const normalized = text(value);
  if (!normalized || !/^\d{4}-\d{2}-\d{2}$/.test(normalized)) throw new Error(code);
  return normalized;
}

async function userId(supabase: SupabaseClient) {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw new Error(error.message);
  if (!data.user) throw new Error('Authentication required');
  return data.user.id;
}

function mapUnit(row: Record<string, unknown>): OperationalUnit {
  return {
    id: String(row.id), farmId: String(row.farm_id), name: String(row.name),
    description: (row.description as string | null) ?? null,
    areaHectares: row.area_hectares == null ? null : String(row.area_hectares),
    centroidLat: row.centroid_lat == null ? null : String(row.centroid_lat),
    centroidLng: row.centroid_lng == null ? null : String(row.centroid_lng),
    managementMode: row.management_mode as OperationalUnit['managementMode'],
    contiguousConfirmed: Boolean(row.contiguous_confirmed),
    createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

function mapSector(row: Record<string, unknown>): PastureSector {
  return {
    id: String(row.id), farmId: String(row.farm_id), operationalUnitId: String(row.operational_unit_id),
    name: String(row.name), areaHectares: String(row.area_hectares),
    sectorKind: row.sector_kind as PastureSector['sectorKind'],
    source: row.source as PastureSector['source'], active: Boolean(row.active),
    notes: (row.notes as string | null) ?? null,
    createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

function mapPastureLink(row: Record<string, unknown>): OperationalUnitPastureLink {
  return {
    id: String(row.id),
    farmId: String(row.farm_id),
    operationalUnitId: String(row.operational_unit_id),
    pastureId: String(row.pasture_id),
    createdAt: String(row.created_at),
  };
}

function relationName(value: unknown) {
  const relation = Array.isArray(value) ? value[0] : value;
  return relation && typeof relation === 'object' && 'name' in relation && typeof relation.name === 'string' ? relation.name : null;
}

function mapGrazingOccupation(row: Record<string, unknown>): GrazingOccupation {
  return {
    id: String(row.id),
    farmId: String(row.farm_id),
    operationalUnitId: String(row.operational_unit_id),
    pastureId: (row.pasture_id as string | null) ?? null,
    sectorId: (row.sector_id as string | null) ?? null,
    sectorName: relationName(row.pasture_sectors),
    lotId: (row.lot_id as string | null) ?? null,
    lotName: relationName(row.lots),
    areaHectares: row.area_hectares == null ? null : String(row.area_hectares),
    occupationKind: (row.occupation_kind as GrazingOccupation['occupationKind']) ?? 'grazing',
    startedAt: String(row.started_at),
    endedAt: (row.ended_at as string | null) ?? null,
    status: row.status as GrazingOccupation['status'],
    notes: (row.notes as string | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function getOperationalUnitsForFarm(farmId: string, customClient?: SupabaseClient) {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase.from('operational_units')
    .select('id,farm_id,name,description,area_hectares,centroid_lat,centroid_lng,management_mode,contiguous_confirmed,created_at,updated_at')
    .eq('farm_id', farmId).order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(mapUnit);
}

export async function getPastureSectorsForFarm(farmId: string, customClient?: SupabaseClient) {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase.from('pasture_sectors')
    .select('id,farm_id,operational_unit_id,name,area_hectares,sector_kind,source,active,notes,created_at,updated_at')
    .eq('farm_id', farmId).eq('active', true).order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(mapSector);
}

export async function getOperationalUnitPastureLinksForFarm(farmId: string, customClient?: SupabaseClient) {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase.from('operational_unit_pastures')
    .select('id,farm_id,operational_unit_id,pasture_id,created_at')
    .eq('farm_id', farmId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(mapPastureLink);
}

export async function getFieldActivitiesForFarm(farmId: string, customClient?: SupabaseClient) {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase.from('field_activities')
    .select('id,farm_id,operational_unit_id,pasture_id,activity_type,sector_id,lot_id,incident_category,priority,due_date,planned_date,completed_date,status,provider,notes,created_at,updated_at,field_mowing_details(sector_id,cut_number,cut_date,area_hectares,is_partial,estimated_yield_kg,actual_yield_kg,destination,weather_notes,quality_notes)')
    .eq('farm_id', farmId).order('planned_date', { ascending: false, nullsFirst: false }).limit(40);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map((row): FieldActivity => {
    const details = Array.isArray(row.field_mowing_details) ? row.field_mowing_details[0] : row.field_mowing_details;
    return {
      id: String(row.id), farmId: String(row.farm_id), operationalUnitId: String(row.operational_unit_id), pastureId: (row.pasture_id as string | null) ?? null,
      activityType: row.activity_type as FieldActivity['activityType'],
      sectorId: (row.sector_id as string | null) ?? null,
      lotId: (row.lot_id as string | null) ?? null,
      incidentCategory: (row.incident_category as FieldActivity['incidentCategory']) ?? null,
      priority: (row.priority as FieldActivity['priority']) ?? 'medium',
      dueDate: (row.due_date as string | null) ?? null,
      plannedDate: row.planned_date as string | null, completedDate: row.completed_date as string | null,
      status: row.status as FieldActivity['status'], provider: row.provider as string | null, notes: row.notes as string | null,
      mowing: details ? {
        sectorId: (details.sector_id as string | null) ?? null,
        cutNumber: details.cut_number as number | null, cutDate: details.cut_date as string | null,
        areaHectares: details.area_hectares == null ? null : String(details.area_hectares),
        isPartial: Boolean(details.is_partial),
        estimatedYieldKg: details.estimated_yield_kg == null ? null : String(details.estimated_yield_kg),
        actualYieldKg: details.actual_yield_kg == null ? null : String(details.actual_yield_kg),
        destination: details.destination as string | null, weatherNotes: details.weather_notes as string | null,
        qualityNotes: details.quality_notes as string | null,
      } : null,
      createdAt: String(row.created_at), updatedAt: String(row.updated_at),
    };
  });
}

export async function createCuadernoActivityForFarm(input: CreateCuadernoActivityInput) {
  const validated = validateCuadernoActivityInput(input as CuadernoActivityInput);
  const supabase = await createClient();
  const createdBy = await userId(supabase);
  let mowingDetails: {
    areaHectares: string | null;
    isPartial: boolean;
    cutNumber: number | null;
    estimatedYieldKg: string | null;
    actualYieldKg: string | null;
    destination: string | null;
    weatherNotes: string | null;
    qualityNotes: string | null;
  } | null = null;
  if (validated.activityType === 'mowing') {
    const cutNumber = text(input.cutNumber);
    const parsedCutNumber = cutNumber ? Number(cutNumber) : null;
    if (parsedCutNumber != null && (!Number.isInteger(parsedCutNumber) || parsedCutNumber <= 0)) {
      throw new Error('mowing_cut_invalid');
    }
    mowingDetails = {
      areaHectares: positiveNumber(input.areaHectares, 'mowing_area_invalid'),
      isPartial: Boolean(input.isPartial),
      cutNumber: parsedCutNumber,
      estimatedYieldKg: positiveNumber(input.estimatedYieldKg, 'mowing_yield_invalid'),
      actualYieldKg: positiveNumber(input.actualYieldKg, 'mowing_yield_invalid'),
      destination: text(input.destination),
      weatherNotes: text(input.weatherNotes),
      qualityNotes: text(input.qualityNotes),
    };
  }

  const preparedEvidence = await prepareFieldEvidenceAssets({
    farmId: validated.farmId,
    documentIds: input.evidenceDocumentIds,
    files: input.evidenceFiles,
  });

  const rpcArgs = {
    p_farm_id: validated.farmId,
    p_operational_unit_id: validated.operationalUnitId,
    p_activity_type: validated.activityType,
    p_activity_date: validated.activityDate,
    p_pasture_id: validated.pastureId,
    p_sector_id: validated.sectorId,
    p_lot_id: validated.lotId,
    p_notes: validated.notes,
    p_incident_category: validated.incidentCategory,
    p_priority: validated.priority,
    p_due_date: validated.dueDate,
    p_create_task: validated.createTask,
    p_area_hectares: mowingDetails?.areaHectares,
    p_is_partial: mowingDetails?.isPartial ?? false,
    p_cut_number: mowingDetails?.cutNumber,
    p_estimated_yield_kg: mowingDetails?.estimatedYieldKg,
    p_actual_yield_kg: mowingDetails?.actualYieldKg,
    p_destination: mowingDetails?.destination,
    p_weather_notes: mowingDetails?.weatherNotes,
    p_quality_notes: mowingDetails?.qualityNotes,
  };
  // Keep the phase-two RPC for activities without evidence; the phase-three RPC
  // extends the same contract only when there are assets to link atomically.
  const { data, error } = preparedEvidence.assetIds.length > 0
    ? await supabase.rpc('create_cuaderno_activity_with_evidence', { ...rpcArgs, p_evidence_asset_ids: preparedEvidence.assetIds })
    : await supabase.rpc('create_cuaderno_activity', rpcArgs);
  if (error) {
    await cleanupPreparedFieldEvidence(preparedEvidence);
    throw new Error(error.message);
  }
  const result = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  if (!result?.activity_id) {
    await cleanupPreparedFieldEvidence(preparedEvidence);
    throw new Error('activity_create_failed');
  }

  const activityId = String(result.activity_id);
  const taskId = result.task_id ? String(result.task_id) : null;
  const evidenceCount = Number(result.evidence_count ?? preparedEvidence.assetIds.length);

  await recordAuditEvent({
    farmId: validated.farmId,
    actorUserId: createdBy,
    action: 'field_activity.created',
    entityType: 'field_activity',
    entityId: activityId,
    metadata: {
      activityType: validated.activityType,
      operationalUnitId: validated.operationalUnitId,
      pastureId: validated.pastureId,
      sectorId: validated.sectorId,
      lotId: validated.lotId,
      incidentCategory: validated.incidentCategory,
      taskId,
      evidenceCount,
    },
  });
  if (preparedEvidence.assetIds.length > 0) {
    for (const asset of preparedEvidence.createdAssets) {
      await recordAuditEvent({
        farmId: validated.farmId,
        actorUserId: createdBy,
        action: 'evidence_asset.created',
        entityType: 'evidence_asset',
        entityId: asset.id,
        metadata: { storagePath: asset.storagePath, fieldActivityId: activityId },
      });
    }
    await recordAuditEvent({
      farmId: validated.farmId,
      actorUserId: createdBy,
      action: 'field_activity.evidence_attached',
      entityType: 'field_activity',
      entityId: activityId,
      metadata: { evidenceCount, evidenceAssetIds: preparedEvidence.assetIds },
    });
  }
  if (taskId) {
    await recordAuditEvent({
      farmId: validated.farmId,
      actorUserId: createdBy,
      action: 'field_activity.task_created',
      entityType: 'alert',
      entityId: taskId,
      metadata: { fieldActivityId: activityId, dueDate: validated.dueDate, priority: validated.priority },
    });
  }

  return { activityId, taskId, evidenceCount };
}

export async function getGrazingOccupationsForFarm(farmId: string, customClient?: SupabaseClient) {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase.from('grazing_occupations')
    .select('id,farm_id,operational_unit_id,pasture_id,sector_id,lot_id,area_hectares,occupation_kind,started_at,ended_at,status,notes,created_at,updated_at,lots(name),pastures(name),pasture_sectors(name)')
    .eq('farm_id', farmId).order('started_at', { ascending: false }).limit(40);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(mapGrazingOccupation);
}

export async function getGrazingOccupationHistoryForFarm(farmId: string, customClient?: SupabaseClient) {
  const client = customClient ?? await createClient();
  const rows = await selectAllPages<Record<string, unknown>>((from, to) => client.from('grazing_occupations')
    .select('id,farm_id,operational_unit_id,pasture_id,sector_id,lot_id,area_hectares,occupation_kind,started_at,ended_at,status,notes,created_at,updated_at,lots(name),pastures(name),pasture_sectors(name)')
    .eq('farm_id', farmId).order('started_at', { ascending: true }).order('id', { ascending: true }).range(from, to));
  return rows.map(mapGrazingOccupation);
}

export async function createOperationalUnitForFarm(input: CreateOperationalUnitInput) {
  if (!input.contiguousConfirmed) throw new Error('operational_unit_contiguity_required');
  const name = text(input.name);
  if (!name) throw new Error('operational_unit_name_required');
  const supabase = await createClient();
  const createdBy = await userId(supabase);
  const areaHectares = positiveNumber(input.areaHectares, 'operational_unit_area_invalid');
  const pastureIds = [...new Set((input.pastureIds ?? []).map((value) => value.trim()).filter(Boolean))];
  const centroidLat = coordinate(input.centroidLat, -90, 90);
  const centroidLng = coordinate(input.centroidLng, -180, 180);
  const { data, error } = await supabase.rpc('create_operational_unit_with_pastures', {
    p_farm_id: input.farmId,
    p_name: name,
    p_description: text(input.description),
    p_area_hectares: areaHectares ? Number(areaHectares) : null,
    p_centroid_lat: centroidLat ? Number(centroidLat) : null,
    p_centroid_lng: centroidLng ? Number(centroidLng) : null,
    p_management_mode: input.managementMode ?? 'operational',
    p_contiguous_confirmed: input.contiguousConfirmed,
    p_pasture_ids: pastureIds,
  });
  if (error) throw new Error(error.code === '23505' ? 'operational_unit_duplicate' : error.message);
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  if (!row?.id) throw new Error('operational_unit_create_failed');
  await recordAuditEvent({ farmId: input.farmId, actorUserId: createdBy, action: 'operational_unit.created', entityType: 'operational_unit', entityId: String(row.id), metadata: { name } });
  if (pastureIds.length > 0) {
    await recordAuditEvent({ farmId: input.farmId, actorUserId: createdBy, action: 'operational_unit.pastures_linked', entityType: 'operational_unit', entityId: String(row.id), metadata: { pastureIds } });
  }
  return mapUnit(row);
}

export async function linkPasturesToOperationalUnitForFarm(input: {
  farmId: string;
  operationalUnitId: string;
  pastureIds: string[];
}) {
  const pastureIds = [...new Set(input.pastureIds.map((value) => value.trim()).filter(Boolean))];
  if (pastureIds.length === 0) return [];

  const supabase = await createClient();
  const createdBy = await userId(supabase);
  const { data: pastures, error: pasturesError } = await supabase
    .from('pastures')
    .select('id')
    .eq('farm_id', input.farmId)
    .in('id', pastureIds);

  if (pasturesError) throw new Error(pasturesError.message);
  if ((pastures ?? []).length !== pastureIds.length) throw new Error('operational_unit_pastures_invalid');

  const rows = pastureIds.map((pastureId) => ({
    farm_id: input.farmId,
    operational_unit_id: input.operationalUnitId,
    pasture_id: pastureId,
    created_by: createdBy,
  }));
  const { data, error } = await supabase
    .from('operational_unit_pastures')
    .upsert(rows, { onConflict: 'operational_unit_id,pasture_id', ignoreDuplicates: true })
    .select('id,farm_id,operational_unit_id,pasture_id,created_at');

  if (error) throw new Error(error.message);
  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: createdBy,
    action: 'operational_unit.pastures_linked',
    entityType: 'operational_unit',
    entityId: input.operationalUnitId,
    metadata: { pastureIds },
  });
  return ((data ?? []) as Record<string, unknown>[]).map(mapPastureLink);
}

export async function createPastureSectorForFarm(input: CreatePastureSectorInput) {
  const name = text(input.name);
  if (!name) throw new Error('sector_name_required');
  const area = positiveNumber(input.areaHectares, 'sector_area_invalid');
  if (!area) throw new Error('sector_area_invalid');
  const supabase = await createClient();
  const createdBy = await userId(supabase);
  const { data, error } = await supabase.from('pasture_sectors').insert({
    farm_id: input.farmId, operational_unit_id: input.operationalUnitId, name, area_hectares: area,
    sector_kind: input.sectorKind ?? 'temporary', source: input.source ?? 'manual', notes: text(input.notes), created_by: createdBy,
  }).select('id,farm_id,operational_unit_id,name,area_hectares,sector_kind,source,active,notes,created_at,updated_at').single();
  if (error) throw new Error(error.code === '23505' ? 'sector_duplicate' : error.message);
  if (!data) throw new Error('sector_create_failed');
  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: createdBy,
    action: 'pasture_sector.created',
    entityType: 'pasture_sector',
    entityId: String(data.id),
    metadata: { operationalUnitId: input.operationalUnitId, name },
  });
  return mapSector(data as Record<string, unknown>);
}

export async function createGrazingOccupationForFarm(input: CreateGrazingOccupationInput) {
  const startedAt = date(input.startedAt, 'occupation_start_invalid');
  const endedAt = input.endedAt ? date(input.endedAt, 'occupation_end_invalid') : null;
  if (endedAt && endedAt < startedAt) throw new Error('occupation_dates_invalid');
  const supabase = await createClient();
  await userId(supabase);
  const { data, error } = await supabase.rpc('create_grazing_occupation_atomic', {
    p_farm_id: input.farmId, p_operational_unit_id: input.operationalUnitId,
    p_started_date: startedAt, p_ended_date: endedAt, p_status: input.status ?? 'active',
    p_pasture_id: text(input.pastureId), p_sector_id: text(input.sectorId), p_lot_id: text(input.lotId),
    p_notes: text(input.notes),
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('grazing_occupation_create_failed');
  return String(data);
}

export async function createMowingActivityForFarm(input: CreateMowingActivityInput) {
  const supabase = await createClient();
  const createdBy = await userId(supabase);
  const plannedDate = input.plannedDate ? date(input.plannedDate, 'mowing_date_invalid') : null;
  const completedDate = input.completedDate ? date(input.completedDate, 'mowing_date_invalid') : null;
  const cutNumber = input.cutNumber ? Number(input.cutNumber) : null;
  if (cutNumber != null && (!Number.isInteger(cutNumber) || cutNumber <= 0)) throw new Error('mowing_cut_invalid');
  const { data, error } = await supabase.from('field_activities').insert({
    farm_id: input.farmId, operational_unit_id: input.operationalUnitId, pasture_id: text(input.pastureId), activity_type: 'mowing', planned_date: plannedDate,
    completed_date: completedDate, status: input.status ?? 'planned', notes: text(input.notes), created_by: createdBy,
  }).select('id').single();
  if (error) throw new Error(error.message);
  const { error: detailError } = await supabase.from('field_mowing_details').insert({
    activity_id: data.id, farm_id: input.farmId, sector_id: text(input.sectorId), area_hectares: positiveNumber(input.areaHectares, 'mowing_area_invalid'), is_partial: Boolean(input.isPartial), cut_number: cutNumber, cut_date: input.cutDate ? date(input.cutDate, 'mowing_date_invalid') : completedDate,
    estimated_yield_kg: positiveNumber(input.estimatedYieldKg, 'mowing_yield_invalid'), actual_yield_kg: positiveNumber(input.actualYieldKg, 'mowing_yield_invalid'),
    destination: text(input.destination), weather_notes: text(input.weatherNotes), quality_notes: text(input.qualityNotes), created_by: createdBy,
  });
  if (detailError) {
    await supabase.from('field_activities').delete().eq('id', data.id).eq('farm_id', input.farmId);
    throw new Error(detailError.message);
  }
  await recordAuditEvent({ farmId: input.farmId, actorUserId: createdBy, action: 'field_activity.mowing_created', entityType: 'field_activity', entityId: String(data.id), metadata: { operationalUnitId: input.operationalUnitId, cutNumber } });
}
