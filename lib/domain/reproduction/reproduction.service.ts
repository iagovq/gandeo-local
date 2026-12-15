import { createClient } from '@/lib/supabase/server';
import { selectAllPages } from '@/lib/supabase/select-all-pages';
import { addBirthMetrics } from '@/lib/domain/reproduction/birth-metrics';
import { normalizeHeatMethod } from '@/lib/domain/reproduction/reproduction.schema';
import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import type {
  HeatDetection,
  BreedingEvent,
  BreedingEventWithDetails,
  PregnancyCheck,
  PregnancyCheckWithDetails,
  Birth,
  BirthWithDetails,
  BirthOffspring,
  CreateHeatInput,
  UpdateHeatInput,
  CreateBreedingInput,
  UpdateBreedingInput,
  CreatePregnancyCheckInput,
  CreateBirthInput,
  UpdateBirthInput,
  ReproductionSummary,
} from '@/lib/domain/reproduction/reproduction.types';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

async function getAuthenticatedUser(supabase: SupabaseClient) {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) {
    throw new Error(error.message);
  }

  if (!user) {
    throw new Error('Authentication required');
  }

  return user;
}

function getRelation(value: unknown) {
  if (Array.isArray(value)) {
    return value[0] as Record<string, unknown> | undefined;
  }

  return value as Record<string, unknown> | null | undefined;
}

function mapHeat(row: Record<string, unknown>): HeatDetection {
  return {
    id: row.id as string,
    farmId: row.farm_id as string,
    animalId: row.animal_id as string,
    detectionDate: row.detection_date as string,
    intensity: row.intensity as HeatDetection['intensity'],
    method: row.method as HeatDetection['method'],
    notes: row.notes as string | null,
    expectedHeatEnd: row.expected_heat_end as string | null,
    createdBy: row.created_by as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapBreeding(row: Record<string, unknown>): BreedingEvent {
  return {
    id: row.id as string,
    farmId: row.farm_id as string,
    femaleId: row.female_id as string,
    method: row.method as BreedingEvent['method'],
    eventDate: row.event_date as string,
    sireId: row.sire_id as string | null,
    sireName: row.sire_name as string | null,
    sireBreed: row.sire_breed as string | null,
    semenBatch: row.semen_batch as string | null,
    technician: row.technician as string | null,
    expectedBirthDate: row.expected_birth_date as string | null,
    status: row.status as BreedingEvent['status'],
    notes: row.notes as string | null,
    createdBy: row.created_by as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapPregnancyCheck(row: Record<string, unknown>): PregnancyCheckWithDetails {
  const animalRaw = getRelation(row.animal);

  return {
    id: row.id as string,
    farmId: row.farm_id as string,
    breedingEventId: row.breeding_event_id as string | null,
    animalId: row.animal_id as string,
    checkDate: row.check_date as string,
    method: row.method as PregnancyCheck['method'],
    result: row.result as PregnancyCheck['result'],
    expectedBirthDate: row.expected_birth_date as string | null,
    notes: row.notes as string | null,
    createdBy: row.created_by as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    animal: animalRaw
      ? {
          earTag: animalRaw.ear_tag as string,
          name: animalRaw.name as string | null,
          sex: animalRaw.sex as string,
          status: animalRaw.status as string,
        }
      : null,
  };
}

function mapBirth(row: Record<string, unknown>): Birth {
  return {
    id: row.id as string,
    farmId: row.farm_id as string,
    motherId: row.mother_id as string,
    breedingEventId: row.breeding_event_id as string | null,
    birthDate: row.birth_date as string,
    birthTime: row.birth_time as string | null,
    birthPlace: row.birth_place as string | null,
    deliveryType: row.delivery_type as Birth['deliveryType'],
    deliveryDifficulty: row.delivery_difficulty as Birth['deliveryDifficulty'],
    deliveryIntervention: row.delivery_intervention as Birth['deliveryIntervention'],
    veterinarianAttended: row.veterinarian_attended as boolean | null,
    sireId: row.sire_id as string | null,
    sireName: row.sire_name as string | null,
    sireEarTag: row.sire_ear_tag_snapshot as string | null,
    sireStatus: row.sire_status as Birth['sireStatus'],
    complications: row.complications as string | null,
    assistedBy: row.assisted_by as string | null,
    notes: row.notes as string | null,
    createdBy: row.created_by as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapOffspring(row: Record<string, unknown>): BirthOffspring {
  const animalRaw = getRelation(row.animal);
  return {
    id: row.id as string,
    farmId: row.farm_id as string,
    birthId: row.birth_id as string,
    animalId: row.animal_id as string,
    birthOrder: row.birth_order as number | null,
    sex: row.sex as string,
    weightKg: row.weight_kg as number | null,
    vitality: row.vitality as string | null,
    outcome: row.outcome as BirthOffspring['outcome'],
    sucklingStatus: row.suckling_status as BirthOffspring['sucklingStatus'],
    notes: row.notes as string | null,
    animal: animalRaw
      ? {
          earTag: animalRaw.ear_tag as string | null,
          name: animalRaw.name as string | null,
          status: animalRaw.status as string,
        }
      : null,
    createdBy: row.created_by as string,
    createdAt: row.created_at as string,
  };
}

/* ───────── Heat Detections ───────── */
export async function getHeatDetectionsForFarm(farmId: string, customClient?: SupabaseClient): Promise<HeatDetection[]> {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('heat_detections')
    .select('*')
    .eq('farm_id', farmId)
    .order('detection_date', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []).map(mapHeat);
}

export async function getHeatDetectionsForAnimal(
  farmId: string,
  animalId: string,
  customClient?: SupabaseClient,
): Promise<HeatDetection[]> {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('heat_detections')
    .select('*')
    .eq('farm_id', farmId)
    .eq('animal_id', animalId)
    .order('detection_date', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []).map(mapHeat);
}

export async function createHeatDetection(
  farmId: string,
  input: CreateHeatInput,
): Promise<HeatDetection> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  // Calcular fin esperado de celo (~21 días ciclo)
  const detectionDate = new Date(input.detectionDate);
  const expectedHeatEnd = new Date(detectionDate);
  expectedHeatEnd.setDate(expectedHeatEnd.getDate() + 1);

  const { data, error } = await supabase
    .from('heat_detections')
    .insert({
      farm_id: farmId,
      animal_id: input.animalId,
      detection_date: input.detectionDate,
      intensity: input.intensity,
      method: normalizeHeatMethod(input.method),
      notes: input.notes ?? null,
      expected_heat_end: expectedHeatEnd.toISOString().split('T')[0],
      created_by: user.id,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  const heat = mapHeat(data);
  await recordAuditEvent({ farmId, actorUserId: user.id, action: 'heat_detection.created', entityType: 'heat_detection', entityId: heat.id, metadata: { animalId: heat.animalId, detectionDate: heat.detectionDate } });
  return heat;
}

export async function updateHeatDetection(
  farmId: string,
  heatId: string,
  input: UpdateHeatInput,
): Promise<HeatDetection> {
  const supabase = await createClient();
  const updateData: Record<string, unknown> = {};

  if (input.animalId) updateData.animal_id = input.animalId;
  if (input.detectionDate) {
    updateData.detection_date = input.detectionDate;
    const detectionDate = new Date(input.detectionDate);
    detectionDate.setDate(detectionDate.getDate() + 1);
    updateData.expected_heat_end = detectionDate.toISOString().split('T')[0];
  }
  if (input.intensity) updateData.intensity = input.intensity;
  if (input.method !== undefined) updateData.method = normalizeHeatMethod(input.method);
  if (input.notes !== undefined) updateData.notes = input.notes ?? null;

  const { data, error } = await supabase
    .from('heat_detections')
    .update(updateData)
    .eq('id', heatId)
    .eq('farm_id', farmId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapHeat(data);
}

/* ───────── Breeding Events ───────── */
export async function getBreedingEventsForFarm(farmId: string, customClient?: SupabaseClient): Promise<BreedingEventWithDetails[]> {
  const supabase = customClient ?? await createClient();
  const data = await selectAllPages<Record<string, unknown>>((from, to) => supabase
    .from('breeding_events')
    .select(`
      *,
      female:animals!breeding_events_female_farm_fk (ear_tag, name),
      sire:animals!breeding_events_sire_farm_fk (ear_tag, name)
    `)
    .eq('farm_id', farmId)
    .order('event_date', { ascending: false }).order('id', { ascending: false }).range(from, to));


  return (data ?? []).map((r: Record<string, unknown>) => {
    const event = mapBreeding(r);
    const femaleRaw = getRelation(r.female);
    const sireRaw = getRelation(r.sire);
    return {
      ...event,
      female: femaleRaw
        ? { earTag: femaleRaw.ear_tag as string, name: femaleRaw.name as string | null }
        : null,
      sire: sireRaw
        ? { earTag: sireRaw.ear_tag as string, name: sireRaw.name as string | null }
        : null,
    };
  });
}

export async function getBreedingEventsForAnimal(
  farmId: string,
  animalId: string,
  customClient?: SupabaseClient,
): Promise<BreedingEventWithDetails[]> {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('breeding_events')
    .select(`
      *,
      female:animals!breeding_events_female_farm_fk (ear_tag, name),
      sire:animals!breeding_events_sire_farm_fk (ear_tag, name)
    `)
    .eq('farm_id', farmId)
    .or(`female_id.eq.${animalId},sire_id.eq.${animalId}`)
    .order('event_date', { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row: Record<string, unknown>) => {
    const event = mapBreeding(row);
    const femaleRaw = getRelation(row.female);
    const sireRaw = getRelation(row.sire);
    return {
      ...event,
      female: femaleRaw
        ? { earTag: femaleRaw.ear_tag as string, name: femaleRaw.name as string | null }
        : null,
      sire: sireRaw
        ? { earTag: sireRaw.ear_tag as string, name: sireRaw.name as string | null }
        : null,
    };
  });
}

export async function createBreedingEvent(
  farmId: string,
  input: CreateBreedingInput,
): Promise<BreedingEvent> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  // Calcular fecha esperada de parto (~283 días para vacuno)
  let expectedBirthDate = input.expectedBirthDate ?? null;
  if (!expectedBirthDate) {
    const eventDate = new Date(input.eventDate);
    const expected = new Date(eventDate);
    expected.setDate(expected.getDate() + 283);
    expectedBirthDate = expected.toISOString().split('T')[0];
  }

  const { data, error } = await supabase
    .from('breeding_events')
    .insert({
      farm_id: farmId,
      female_id: input.femaleId,
      method: input.method,
      status: input.status ?? 'pending',
      event_date: input.eventDate,
      sire_id: input.sireId ?? null,
      sire_name: input.sireName ?? null,
      sire_breed: input.sireBreed ?? null,
      semen_batch: input.semenBatch ?? null,
      technician: input.technician ?? null,
      expected_birth_date: expectedBirthDate,
      notes: input.notes ?? null,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  const event = mapBreeding(data);
  await recordAuditEvent({ farmId, actorUserId: user.id, action: 'breeding_event.created', entityType: 'breeding_event', entityId: event.id, metadata: { femaleId: event.femaleId, eventDate: event.eventDate, method: event.method } });
  return event;
}

export async function updateBreedingEvent(
  farmId: string,
  eventId: string,
  input: UpdateBreedingInput,
): Promise<BreedingEvent> {
  const supabase = await createClient();
  const updateData: Record<string, unknown> = {};

  if (input.femaleId) updateData.female_id = input.femaleId;
  if (input.method) updateData.method = input.method;
  if (input.eventDate) updateData.event_date = input.eventDate;
  if (input.sireId !== undefined) updateData.sire_id = input.sireId ?? null;
  if (input.sireName !== undefined) updateData.sire_name = input.sireName ?? null;
  if (input.sireBreed !== undefined) updateData.sire_breed = input.sireBreed ?? null;
  if (input.semenBatch !== undefined) updateData.semen_batch = input.semenBatch ?? null;
  if (input.technician !== undefined) updateData.technician = input.technician ?? null;
  if (input.expectedBirthDate !== undefined) updateData.expected_birth_date = input.expectedBirthDate ?? null;
  if (input.status) updateData.status = input.status;
  if (input.notes !== undefined) updateData.notes = input.notes ?? null;

  const { data, error } = await supabase
    .from('breeding_events')
    .update(updateData)
    .eq('id', eventId)
    .eq('farm_id', farmId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapBreeding(data);
}

export async function updateBreedingEventStatus(
  farmId: string,
  eventId: string,
  status: BreedingEvent['status'],
): Promise<BreedingEvent> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('breeding_events')
    .update({ status })
    .eq('id', eventId)
    .eq('farm_id', farmId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapBreeding(data);
}

/* ───────── Pregnancy Checks ───────── */
export async function getPregnancyChecksForFarm(farmId: string, customClient?: SupabaseClient): Promise<PregnancyCheckWithDetails[]> {
  const supabase = customClient ?? await createClient();
  const rows = await selectAllPages<Record<string, unknown>>(async (from, to) => {
    const { data, error } = await supabase
      .from('pregnancy_checks')
      .select(`
        *,
        animal:animals!pregnancy_checks_animal_farm_fk (ear_tag, name, sex, status)
      `)
      .eq('farm_id', farmId)
      .order('check_date', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to);
    return { data: (data ?? null) as Record<string, unknown>[] | null, error };
  });

  return rows.map(mapPregnancyCheck);
}

export async function createPregnancyCheck(
  farmId: string,
  input: CreatePregnancyCheckInput,
): Promise<PregnancyCheck> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data, error } = await supabase
    .from('pregnancy_checks')
    .insert({
      farm_id: farmId,
      breeding_event_id: input.breedingEventId ?? null,
      animal_id: input.animalId,
      check_date: input.checkDate,
      method: input.method ?? null,
      result: input.result,
      expected_birth_date: input.expectedBirthDate ?? null,
      notes: input.notes ?? null,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  const check = mapPregnancyCheck(data);
  await recordAuditEvent({ farmId, actorUserId: user.id, action: 'pregnancy_check.created', entityType: 'pregnancy_check', entityId: check.id, metadata: { animalId: check.animalId, checkDate: check.checkDate, result: check.result } });
  return check;
}

/* ───────── Births ───────── */
export async function getBirthsForFarm(farmId: string, customClient?: SupabaseClient): Promise<BirthWithDetails[]> {
  const supabase = customClient ?? await createClient();
  const data = await selectAllPages<Record<string, unknown>>((from, to) => supabase
    .from('births')
    .select(`
      *,
      mother:animals!births_mother_farm_fk (ear_tag, name, birth_date),
      sire:animals!births_sire_farm_fk (ear_tag, name),
      offspring:birth_offspring!birth_offspring_birth_farm_fk (*, animal:animals!birth_offspring_animal_farm_fk (ear_tag, name, status))
    `)
    .eq('farm_id', farmId)
    .order('birth_date', { ascending: false }).order('id', { ascending: false }).range(from, to));


  const births = (data ?? []).map((r: Record<string, unknown>) => {
    const birth = mapBirth(r);
    const motherRaw = getRelation(r.mother);
    const sireRaw = getRelation(r.sire);
    const offspringRaw = r.offspring as Record<string, unknown>[] | null;
    return {
      ...birth,
      mother: motherRaw
        ? { earTag: motherRaw.ear_tag as string | null, name: motherRaw.name as string | null, birthDate: motherRaw.birth_date as string | null }
        : null,
      sire: sireRaw ? { earTag: sireRaw.ear_tag as string | null, name: sireRaw.name as string | null } : null,
      offspring: (offspringRaw ?? []).map(mapOffspring),
    };
  });
  return addBirthMetrics(births);
}

export async function getBirthsForMother(
  farmId: string,
  animalId: string,
  customClient?: SupabaseClient,
): Promise<BirthWithDetails[]> {
  const births = await getBirthsForFarm(farmId, customClient);
  return births.filter((birth) => birth.motherId === animalId);
}

export async function createBirth(
  farmId: string,
  input: CreateBirthInput,
): Promise<Birth> {
  const supabase = await createClient();
  await getAuthenticatedUser(supabase);
  const offspring = input.offspring ?? [];
  if (offspring.length === 0) throw new Error('birth_calves_required');

  const { data, error } = await supabase.rpc('create_birth_with_calves', {
    p_farm_id: farmId,
    p_mother_id: input.motherId,
    p_birth_date: input.birthDate,
    p_birth_time: input.birthTime || null,
    p_birth_place: input.birthPlace || null,
    p_delivery_difficulty: input.deliveryDifficulty ?? 'unknown',
    p_delivery_intervention: input.deliveryIntervention ?? 'unknown',
    p_veterinarian_attended: input.veterinarianAttended,
    p_breeding_event_id: input.breedingEventId || null,
    p_sire_id: input.sireId || null,
    p_sire_name: input.sireName || null,
    p_sire_unknown: input.sireUnknown ?? false,
    p_assisted_by: input.assistedBy || null,
    p_complications: input.complications || null,
    p_notes: input.notes || null,
    p_offspring: offspring,
  });

  if (error) throw new Error(error.message);
  const birthId = (data as { birthId?: string } | null)?.birthId;
  if (!birthId) throw new Error('birth_create_failed');
  const { data: birthData, error: birthError } = await supabase
    .from('births')
    .select('*')
    .eq('id', birthId)
    .eq('farm_id', farmId)
    .single();
  if (birthError) throw new Error(birthError.message);
  return mapBirth(birthData as Record<string, unknown>);
}

export async function updateBirth(
  farmId: string,
  birthId: string,
  input: UpdateBirthInput,
): Promise<Birth> {
  const supabase = await createClient();
  await getAuthenticatedUser(supabase);
  const { data: existingData, error: existingError } = await supabase
    .from('births')
    .select('*')
    .eq('farm_id', farmId)
    .eq('id', birthId)
    .single();
  if (existingError) throw new Error(existingError.message);
  const existing = existingData as Record<string, unknown>;

  let offspring = input.offspring;
  if (!offspring) {
    const { data: offspringData, error: offspringError } = await supabase
      .from('birth_offspring')
      .select('*, animal:animals!birth_offspring_animal_farm_fk(ear_tag,name)')
      .eq('farm_id', farmId)
      .eq('birth_id', birthId);
    if (offspringError) throw new Error(offspringError.message);
    offspring = (offspringData ?? []).map((raw) => {
      const row = raw as Record<string, unknown>;
      const animal = getRelation(row.animal);
      return {
        animalId: row.animal_id as string,
        earTag: animal?.ear_tag as string | undefined,
        name: animal?.name as string | undefined,
        sex: row.sex as string,
        outcome: row.outcome as NonNullable<CreateBirthInput['offspring']>[number]['outcome'],
        weightKg: row.weight_kg == null ? undefined : Number(row.weight_kg),
        sucklingStatus: row.suckling_status as NonNullable<CreateBirthInput['offspring']>[number]['sucklingStatus'],
        notes: row.notes as string | undefined,
      };
    });
  }

  const effective = {
    motherId: input.motherId ?? String(existing.mother_id),
    birthDate: input.birthDate ?? String(existing.birth_date),
    birthTime: input.birthTime ?? (existing.birth_time as string | null) ?? undefined,
    birthPlace: input.birthPlace ?? (existing.birth_place as string | null) ?? undefined,
    deliveryDifficulty: input.deliveryDifficulty ?? (existing.delivery_difficulty as CreateBirthInput['deliveryDifficulty'] | null) ?? 'unknown',
    deliveryIntervention: input.deliveryIntervention ?? (existing.delivery_intervention as CreateBirthInput['deliveryIntervention'] | null) ?? 'unknown',
    veterinarianAttended: input.veterinarianAttended ?? (existing.veterinarian_attended as boolean | null) ?? false,
    breedingEventId: input.breedingEventId ?? (existing.breeding_event_id as string | null) ?? undefined,
    sireId: input.sireId ?? (existing.sire_id as string | null) ?? undefined,
    sireName: input.sireName ?? (existing.sire_name as string | null) ?? undefined,
    sireUnknown: input.sireUnknown ?? existing.sire_status === 'unknown',
    assistedBy: input.assistedBy ?? (existing.assisted_by as string | null) ?? undefined,
    complications: input.complications ?? (existing.complications as string | null) ?? undefined,
    notes: input.notes ?? (existing.notes as string | null) ?? undefined,
    offspring,
  };

  const { error } = await supabase.rpc('update_birth_with_calves', {
    p_farm_id: farmId,
    p_birth_id: birthId,
    p_mother_id: effective.motherId,
    p_birth_date: effective.birthDate,
    p_birth_time: effective.birthTime || null,
    p_birth_place: effective.birthPlace || null,
    p_delivery_difficulty: effective.deliveryDifficulty,
    p_delivery_intervention: effective.deliveryIntervention,
    p_veterinarian_attended: effective.veterinarianAttended,
    p_breeding_event_id: effective.breedingEventId || null,
    p_sire_id: effective.sireId || null,
    p_sire_name: effective.sireName || null,
    p_sire_unknown: effective.sireUnknown,
    p_assisted_by: effective.assistedBy || null,
    p_complications: effective.complications || null,
    p_notes: effective.notes || null,
    p_offspring: effective.offspring ?? [],
  });

  if (error) throw new Error(error.message);
  const { data: birthData, error: birthError } = await supabase
    .from('births')
    .select('*')
    .eq('id', birthId)
    .eq('farm_id', farmId)
    .single();
  if (birthError) throw new Error(birthError.message);
  return mapBirth(birthData as Record<string, unknown>);
}

/* ───────── Summary ───────── */
export async function getReproductionSummary(farmId: string, customClient?: SupabaseClient): Promise<ReproductionSummary> {
  const supabase = customClient ?? await createClient();

  const now = new Date().toISOString().split('T')[0];
  const yearStart = `${new Date().getFullYear()}-01-01`;

  const [breedingRes, confirmedRes, pendingBirthsRes, birthsRes, upcomingRes] = await Promise.all([
    supabase.from('breeding_events').select('*', { count: 'exact', head: true }).eq('farm_id', farmId),
    supabase.from('breeding_events').select('*', { count: 'exact', head: true }).eq('farm_id', farmId).eq('status', 'confirmed'),
    supabase.from('breeding_events').select('*', { count: 'exact', head: true }).eq('farm_id', farmId).eq('status', 'pending').gte('expected_birth_date', now),
    supabase.from('births').select('*', { count: 'exact', head: true }).eq('farm_id', farmId).gte('birth_date', yearStart),
    supabase.from('breeding_events').select('*', { count: 'exact', head: true }).eq('farm_id', farmId).eq('status', 'confirmed').gte('expected_birth_date', now).lte('expected_birth_date', new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]),
  ]);

  return {
    totalBreedingEvents: breedingRes.count ?? 0,
    confirmedPregnancies: confirmedRes.count ?? 0,
    pendingBirths: pendingBirthsRes.count ?? 0,
    totalBirthsThisYear: birthsRes.count ?? 0,
    upcomingExpectedBirths: upcomingRes.count ?? 0,
  };
}
