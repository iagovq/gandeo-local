import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { createClient } from '@/lib/supabase/server';
import { selectAllPages } from '@/lib/supabase/select-all-pages';
import {
  gestationEventTypes,
  gestationOutcomes,
  type CreateGestationEventInput,
  type GestationEvent,
  type UpdateGestationEventInput,
} from '@/lib/domain/reproduction/gestation-event.types';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

function text(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized || null;
}

function date(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('gestation_date_invalid');
  return value;
}

function normalizeDetails(value: Record<string, unknown> | undefined) {
  if (value == null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('gestation_details_invalid');

  const details: Record<string, unknown> = {};
  if ('pregnancyWeeks' in value) {
    const rawWeeks = value.pregnancyWeeks;
    if (rawWeeks == null || rawWeeks === '') {
      details.pregnancyWeeks = null;
    } else {
      const weeks = Number(rawWeeks);
      if (!Number.isInteger(weeks) || weeks < 0 || weeks > 52) throw new Error('gestation_weeks_invalid');
      details.pregnancyWeeks = weeks;
    }
  }
  if ('treatment' in value) {
    const rawTreatment = value.treatment;
    if (rawTreatment != null && typeof rawTreatment !== 'string') throw new Error('gestation_details_invalid');
    const treatment = typeof rawTreatment === 'string' ? rawTreatment.trim() : '';
    if (treatment.length > 500) throw new Error('gestation_details_invalid');
    details.treatment = treatment || null;
  }
  return details;
}

function validateOutcome(outcome: CreateGestationEventInput['outcome']) {
  if (outcome != null && !gestationOutcomes.includes(outcome)) throw new Error('gestation_outcome_invalid');
}

async function getUser(supabase: SupabaseClient) {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw new Error(error.message);
  if (!data.user) throw new Error('Authentication required');
  return data.user;
}

function relation<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function mapEvent(row: Record<string, unknown>): GestationEvent {
  const animal = relation(row.animals as { ear_tag?: string; name?: string | null } | { ear_tag?: string; name?: string | null }[] | null);
  return {
    id: String(row.id), farmId: String(row.farm_id), animalId: String(row.animal_id),
    animalLabel: animal ? `${animal.ear_tag}${animal.name ? ` · ${animal.name}` : ''}` : null,
    breedingEventId: (row.breeding_event_id as string | null) ?? null,
    eventType: row.event_type as GestationEvent['eventType'], eventDate: String(row.event_date),
    outcome: (row.outcome as GestationEvent['outcome']) ?? null,
    details: (row.details as Record<string, unknown>) ?? {}, notes: (row.notes as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

export async function getGestationEventsForFarm(farmId: string, customClient?: SupabaseClient) {
  const supabase = customClient ?? await createClient();
  const rows = await selectAllPages<Record<string, unknown>>(async (from, to) => {
    const { data, error } = await supabase
      .from('gestation_events')
      .select('id,farm_id,animal_id,breeding_event_id,event_type,event_date,outcome,details,notes,created_at,animals(ear_tag,name)')
      .eq('farm_id', farmId)
      .order('event_date', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to);
    return { data: (data ?? null) as Record<string, unknown>[] | null, error };
  });
  return rows.map(mapEvent);
}

export async function getGestationEventsForAnimal(
  farmId: string,
  animalId: string,
  customClient?: SupabaseClient,
) {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('gestation_events')
    .select('id,farm_id,animal_id,breeding_event_id,event_type,event_date,outcome,details,notes,created_at,animals(ear_tag,name)')
    .eq('farm_id', farmId)
    .eq('animal_id', animalId)
    .order('event_date', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(mapEvent);
}

export async function createGestationEventForFarm(input: CreateGestationEventInput) {
  if (!gestationEventTypes.includes(input.eventType)) throw new Error('gestation_type_invalid');
  validateOutcome(input.outcome);
  const animalId = text(input.animalId);
  if (!animalId) throw new Error('animal_required');
  const supabase = await createClient();
  const user = await getUser(supabase);
  const eventDate = date(input.eventDate);
  const details = normalizeDetails(input.details);
  const { data, error } = await supabase.from('gestation_events').insert({
    farm_id: input.farmId,
    animal_id: animalId,
    breeding_event_id: text(input.breedingEventId),
    event_type: input.eventType,
    event_date: eventDate,
    outcome: input.outcome ?? null,
    details,
    notes: text(input.notes),
    created_by: user.id,
  }).select('id,farm_id,animal_id,breeding_event_id,event_type,event_date,outcome,details,notes,created_at').single();
  if (error) throw new Error(error.message);
  await recordAuditEvent({ farmId: input.farmId, actorUserId: user.id, action: 'gestation_event.created', entityType: 'gestation_event', entityId: String(data.id), metadata: { eventType: input.eventType, animalId: input.animalId } });
  return mapEvent(data as Record<string, unknown>);
}

export async function updateGestationEventForFarm(input: UpdateGestationEventInput) {
  if (!gestationEventTypes.includes(input.eventType)) throw new Error('gestation_type_invalid');
  validateOutcome(input.outcome);
  const animalId = text(input.animalId);
  if (!animalId) throw new Error('animal_required');
  const supabase = await createClient();
  const user = await getUser(supabase);
  const eventDate = date(input.eventDate);
  const eventId = text(input.eventId);
  if (!eventId) throw new Error('gestation_event_required');

  const { data: existing, error: existingError } = await supabase
    .from('gestation_events')
    .select('details')
    .eq('farm_id', input.farmId)
    .eq('id', eventId)
    .maybeSingle();
  if (existingError) throw new Error(existingError.message);
  if (!existing) throw new Error('gestation_event_required');
  const existingDetails = (existing.details as Record<string, unknown> | null) ?? {};
  const details = normalizeDetails(input.details);

  const { data, error } = await supabase
    .from('gestation_events')
    .update({
      animal_id: animalId,
      breeding_event_id: text(input.breedingEventId),
      event_type: input.eventType,
      event_date: eventDate,
      outcome: input.outcome ?? null,
      details: { ...existingDetails, ...details },
      notes: text(input.notes),
    })
    .eq('farm_id', input.farmId)
    .eq('id', eventId)
    .select('id,farm_id,animal_id,breeding_event_id,event_type,event_date,outcome,details,notes,created_at')
    .single();
  if (error) throw new Error(error.message);

  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: user.id,
    action: 'gestation_event.updated',
    entityType: 'gestation_event',
    entityId: eventId,
    metadata: { eventType: input.eventType, animalId: input.animalId },
  });
  return mapEvent(data as Record<string, unknown>);
}
