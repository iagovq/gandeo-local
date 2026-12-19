import { cache } from 'react';
import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import {
  getDocumentsForAnimal,
  getDocumentsForFarm,
} from '@/lib/domain/documents/document.service';
import { getTreatmentsForAnimal } from '@/lib/domain/health/health.service';
import {
  getBirthsForFarm,
  getBreedingEventsForAnimal,
  getHeatDetectionsForAnimal,
} from '@/lib/domain/reproduction/reproduction.service';
import {
  getTransactionsForAnimal,
  getTransactionsForFarm,
} from '@/lib/domain/transactions/transaction.service';
import { getWeightRecordsForAnimal } from '@/lib/domain/weight/weight.service';
import { getAnimalFeedOverviewForAnimal } from '@/lib/domain/feed/feed-plan.service';
import { getGestationEventsForAnimal } from '@/lib/domain/reproduction/gestation-event.service';
import {
  normalizeCreateAnimalInput,
  normalizeUpdateAnimalInput,
} from '@/lib/domain/animals/animal.schema';
import {
  animalPhotoMaxBytes,
  getAnimalPhotoStoragePath,
  isAllowedAnimalPhotoMimeType,
} from '@/lib/domain/animals/animal-photo-rules';
import { assertFileSignature } from '@/lib/security/file-signatures';
import type {
  Animal,
  AnimalDetail,
  AnimalEvent,
  AnimalEventType,
  AnimalPhoto,
  AnimalNoteVersion,
  AnimalSex,
  AnimalStatus,
  AnimalIxpStatus,
  AnimalSummary,
  CreateAnimalInput,
  DeletedAnimal,
  RetireAnimalInput,
  UpdateAnimalInput,
  UpdateAnimalProfileFields,
} from '@/lib/domain/animals/animal.types';
import { animalIxpStatuses, animalSexes } from '@/lib/domain/animals/animal.types';
import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import { createClient } from '@/lib/supabase/server';
import { selectAllPages } from '@/lib/supabase/select-all-pages';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

function getTodayInMadrid() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

type AnimalRow = {
  id: string;
  farm_id: string;
  lot_id: string | null;
  ear_tag: string | null;
  name: string | null;
  sex: AnimalSex;
  breed: string | null;
  birth_date: string | null;
  entry_date: string | null;
  exit_date: string | null;
  status: AnimalStatus;
  origin: string | null;
  mother_ear_tag: string | null;
  father_ear_tag: string | null;
  notes: string | null;
  ixp_status: AnimalIxpStatus;
  ixp_date: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type DeletedAnimalRow = AnimalRow & {
  deleted_at: string;
  deleted_by: string | null;
  purge_after: string;
};

type AnimalEventRow = {
  id: string;
  animal_id: string;
  farm_id: string;
  type: AnimalEventType;
  event_date: string;
  notes: string | null;
  created_by: string;
  created_at: string;
};

type AnimalPhotoRow = {
  id: string;
  farm_id: string;
  animal_id: string;
  storage_path: string;
  original_filename: string;
  mime_type: string | null;
  size_bytes: number | null;
  is_primary: boolean;
  created_by: string;
  created_at: string;
};

type AnimalNoteVersionRow = {
  id: string;
  farm_id: string;
  animal_id: string;
  note: string | null;
  source: AnimalNoteVersion['source'];
  created_by: string;
  created_at: string;
};

function mapAnimal(row: AnimalRow): Animal {
  return {
    id: row.id,
    farmId: row.farm_id,
    lotId: row.lot_id,
    earTag: row.ear_tag,
    name: row.name,
    sex: row.sex,
    breed: row.breed,
    birthDate: row.birth_date,
    entryDate: row.entry_date,
    exitDate: row.exit_date,
    status: row.status,
    origin: row.origin,
    motherEarTag: row.mother_ear_tag,
    fatherEarTag: row.father_ear_tag,
    notes: row.notes,
    ixpStatus: row.ixp_status,
    ixpDate: row.ixp_date,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDeletedAnimal(row: DeletedAnimalRow): DeletedAnimal {
  return {
    ...mapAnimal(row),
    deletedAt: row.deleted_at,
    deletedBy: row.deleted_by,
    purgeAfter: row.purge_after,
  };
}

function mapAnimalEvent(row: AnimalEventRow): AnimalEvent {
  return {
    id: row.id,
    animalId: row.animal_id,
    farmId: row.farm_id,
    type: row.type,
    eventDate: row.event_date,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

function mapAnimalPhoto(row: AnimalPhotoRow): AnimalPhoto {
  return {
    id: row.id,
    farmId: row.farm_id,
    animalId: row.animal_id,
    storagePath: row.storage_path,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    isPrimary: row.is_primary,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

function mapAnimalNoteVersion(row: AnimalNoteVersionRow): AnimalNoteVersion {
  return {
    id: row.id,
    farmId: row.farm_id,
    animalId: row.animal_id,
    note: row.note,
    source: row.source,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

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

async function createAnimalEvent(input: {
  animalId: string;
  farmId: string;
  type: AnimalEventType;
  eventDate?: string | null;
  notes?: string | null;
  createdBy: string;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('animal_events')
    .insert({
      animal_id: input.animalId,
      farm_id: input.farmId,
      type: input.type,
      event_date: input.eventDate ?? undefined,
      notes: input.notes ?? null,
      created_by: input.createdBy,
    })
    .select('id,animal_id,farm_id,type,event_date,notes,created_by,created_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapAnimalEvent(data as AnimalEventRow);
}

export async function getAnimalsForFarm(farmId: string, customClient?: SupabaseClient) {
  if (!customClient) {
    return getAnimalsForFarmCached(farmId);
  }
  return fetchAnimalsForFarm(farmId, customClient);
}

async function fetchAnimalsForFarm(farmId: string, supabase: SupabaseClient) {
  const rows = await selectAllPages<AnimalRow>(async (from, to) => {
    const { data, error } = await supabase
      .from('animals')
      .select(
        'id,farm_id,lot_id,ear_tag,name,sex,breed,birth_date,entry_date,exit_date,status,origin,mother_ear_tag,father_ear_tag,notes,ixp_status,ixp_date,created_by,created_at,updated_at',
      )
      .eq('farm_id', farmId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to);

    return { data: data as AnimalRow[] | null, error };
  });

  return rows.map(mapAnimal);
}

const getAnimalsForFarmCached = cache(async (farmId: string) => {
  const supabase = await createClient();
  return fetchAnimalsForFarm(farmId, supabase);
});

export async function getAnimalForFarm(farmId: string, animalId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('animals')
    .select(
      'id,farm_id,lot_id,ear_tag,name,sex,breed,birth_date,entry_date,exit_date,status,origin,mother_ear_tag,father_ear_tag,notes,ixp_status,ixp_date,created_by,created_at,updated_at',
    )
    .eq('farm_id', farmId)
    .eq('id', animalId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? mapAnimal(data as AnimalRow) : null;
}

export async function getTrashedAnimalsForFarm(farmId: string): Promise<DeletedAnimal[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    'list_deleted_animals_for_farm',
    { target_farm_id: farmId },
  );

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as DeletedAnimalRow[]).map(mapDeletedAnimal);
}

export async function getAnimalEventsForAnimal(farmId: string, animalId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('animal_events')
    .select('id,animal_id,farm_id,type,event_date,notes,created_by,created_at')
    .eq('farm_id', farmId)
    .eq('animal_id', animalId)
    .order('event_date', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as AnimalEventRow[]).map(mapAnimalEvent);
}

export async function getAnimalNoteHistoryForAnimal(farmId: string, animalId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('animal_note_versions')
    .select('id,farm_id,animal_id,note,source,created_by,created_at')
    .eq('farm_id', farmId)
    .eq('animal_id', animalId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return ((data ?? []) as AnimalNoteVersionRow[]).map(mapAnimalNoteVersion);
}

async function createAnimalNoteVersion(input: {
  farmId: string;
  animalId: string;
  note: string | null;
  source: AnimalNoteVersion['source'];
  createdBy: string;
}) {
  const supabase = await createClient();
  const { error } = await supabase.from('animal_note_versions').insert({
    farm_id: input.farmId,
    animal_id: input.animalId,
    note: input.note,
    source: input.source,
    created_by: input.createdBy,
  });
  if (error) throw new Error(error.message);
}

export async function createAnimalNoteForFarm(input: {
  farmId: string;
  animalId: string;
  eventDate: string;
  note: string;
}) {
  const note = input.note.trim();
  if (!note || note.length > 2_000) throw new Error('animal_note_invalid');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.eventDate)) throw new Error('animal_note_date_invalid');

  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data: animal, error: animalError } = await supabase
    .from('animals')
    .select('id')
    .eq('id', input.animalId)
    .eq('farm_id', input.farmId)
    .is('deleted_at', null)
    .maybeSingle();
  if (animalError) throw new Error(animalError.message);
  if (!animal) throw new Error('animal_not_found');

  await createAnimalNoteVersion({
    farmId: input.farmId,
    animalId: input.animalId,
    note,
    source: 'gandino',
    createdBy: user.id,
  });
  const event = await createAnimalEvent({
    farmId: input.farmId,
    animalId: input.animalId,
    type: 'note',
    eventDate: input.eventDate,
    notes: note,
    createdBy: user.id,
  });
  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: user.id,
    action: 'animal.note_created',
    entityType: 'animal',
    entityId: input.animalId,
    metadata: { eventId: event.id, eventDate: input.eventDate, source: 'gandino' },
  });
  return event;
}

export async function getRetiredAnimalsForFarm(farmId: string) {
  const animals = await getAnimalsForFarm(farmId);
  return animals.filter((animal) => animal.status !== 'active');
}

export async function getAnimalHistory(farmId: string, animalId: string) {
  const [animal, events, weights, transactions, documents] = await Promise.all([
    getAnimalForFarm(farmId, animalId),
    getAnimalEventsForAnimal(farmId, animalId),
    getWeightRecordsForAnimal(farmId, animalId),
    getTransactionsForFarm(farmId),
    getDocumentsForFarm(farmId),
  ]);

  if (!animal) {
    throw new Error('animal_not_found');
  }

  return {
    animal,
    events,
    weights,
    transactions,
    documents,
  };
}

export async function getAnimalPhotoSignedUrl(storagePath: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from('animal-photos')
    .createSignedUrl(storagePath, 60 * 15);

  if (error) {
    throw new Error(error.message);
  }

  return data.signedUrl;
}

async function getAnimalPhotoSignedUrlsBatch(
  supabase: Awaited<ReturnType<typeof createClient>>,
  storagePaths: string[],
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const uniquePaths = [...new Set(storagePaths.filter(Boolean))];
  if (uniquePaths.length === 0) return result;

  const chunkSize = 100;
  for (let i = 0; i < uniquePaths.length; i += chunkSize) {
    const chunk = uniquePaths.slice(i, i + chunkSize);
    const { data, error } = await supabase.storage
      .from('animal-photos')
      .createSignedUrls(chunk, 60 * 15);

    if (!error && Array.isArray(data)) {
      for (let idx = 0; idx < chunk.length; idx += 1) {
        const signed = data[idx]?.signedUrl;
        if (signed) {
          result.set(chunk[idx], signed);
        }
      }
    }
  }

  // Fallback for any path not returned by batch signing (e.g. minimal local storage gateway).
  const missing = uniquePaths.filter((path) => !result.has(path));
  if (missing.length > 0) {
    await Promise.all(
      missing.map(async (path) => {
        const signedUrl = await getAnimalPhotoSignedUrl(path);
        result.set(path, signedUrl);
      }),
    );
  }

  return result;
}

export async function getAnimalPhotosForAnimal(farmId: string, animalId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('animal_photos')
    .select('id,farm_id,animal_id,storage_path,original_filename,mime_type,size_bytes,is_primary,created_by,created_at')
    .eq('farm_id', farmId)
    .eq('animal_id', animalId)
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  const photos = ((data ?? []) as AnimalPhotoRow[]).map(mapAnimalPhoto);
  const signedMap = await getAnimalPhotoSignedUrlsBatch(
    supabase,
    photos.map((photo) => photo.storagePath),
  );

  return photos.map((photo) => ({
    ...photo,
    signedUrl: signedMap.get(photo.storagePath) ?? '',
  }));
}

export async function getPrimaryAnimalPhotoUrlsForFarm(farmId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('animal_photos')
    .select('id,farm_id,animal_id,storage_path,original_filename,mime_type,size_bytes,is_primary,created_by,created_at')
    .eq('farm_id', farmId)
    .eq('is_primary', true);

  if (error) {
    throw new Error(error.message);
  }

  const photos = ((data ?? []) as AnimalPhotoRow[]).map(mapAnimalPhoto);
  if (photos.length === 0) return {};

  const signedMap = await getAnimalPhotoSignedUrlsBatch(
    supabase,
    photos.map((photo) => photo.storagePath),
  );

  const entries = photos.map((photo) => [
    photo.animalId,
    signedMap.get(photo.storagePath) ?? '',
  ] as const);

  return Object.fromEntries(entries);
}

export async function uploadAnimalPhoto(input: {
  farmId: string;
  animalId: string;
  file: File;
}) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  if (!isAllowedAnimalPhotoMimeType(input.file.type)) {
    throw new Error('animal_photo_type_invalid');
  }

  if (input.file.size > animalPhotoMaxBytes) {
    throw new Error('animal_photo_too_large');
  }

  try {
    await assertFileSignature(input.file, input.file.type);
  } catch {
    throw new Error('animal_photo_type_invalid');
  }

  const animal = await getAnimalForFarm(input.farmId, input.animalId);

  if (!animal) {
    throw new Error('animal_not_found');
  }

  const { count, error: countError } = await supabase
    .from('animal_photos')
    .select('id', { count: 'exact', head: true })
    .eq('farm_id', input.farmId)
    .eq('animal_id', input.animalId);

  if (countError) {
    throw new Error(countError.message);
  }

  const storagePath = getAnimalPhotoStoragePath({
    farmId: input.farmId,
    animalId: input.animalId,
    filename: input.file.name,
  });
  const { error: uploadError } = await supabase.storage
    .from('animal-photos')
    .upload(storagePath, input.file, {
      contentType: input.file.type,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data, error } = await supabase
    .from('animal_photos')
    .insert({
      farm_id: input.farmId,
      animal_id: input.animalId,
      storage_path: storagePath,
      original_filename: input.file.name,
      mime_type: input.file.type,
      size_bytes: input.file.size,
      is_primary: (count ?? 0) === 0,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapAnimalPhoto(data as AnimalPhotoRow);
}

function normalizeRetirementDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('animal_exit_date_invalid');
  }

  return value;
}

export async function retireAnimal(input: RetireAnimalInput) {
  const supabase = await createClient();
  await getAuthenticatedUser(supabase);
  const { data, error } = await supabase.rpc('retire_animal_atomic', {
    p_farm_id: input.farmId,
    p_animal_id: input.animalId,
    p_date: normalizeRetirementDate(input.date),
    p_reason: input.reason,
    p_destination: input.destination ?? null,
    p_notes: input.notes ?? null,
    p_price: input.price ?? null,
  });
  if (error) throw new Error(error.message);
  if (!data?.animal) throw new Error('animal_retirement_result_missing');
  return { animal: mapAnimal(data.animal as AnimalRow), draftTransactionId: data.draftTransactionId as string | null };
}

export async function trashAnimal(input: { farmId: string; animalId: string }) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const animal = await getAnimalForFarm(input.farmId, input.animalId);

  if (!animal) {
    throw new Error('animal_trash_not_found');
  }

  const { data, error } = await supabase
    .rpc('trash_animal_for_current_user', { target_animal_id: animal.id })
    .single();

  if (error) {
    if (error.code === '42501' || error.message.includes('permission_denied')) {
      throw new Error('animal_trash_permission_denied');
    }
    if (error.message.includes('not_found')) {
      throw new Error('animal_trash_not_found');
    }
    throw new Error(error.message);
  }

  const deletedAnimal = mapDeletedAnimal(data as DeletedAnimalRow);

  await recordAuditEvent({
    farmId: animal.farmId,
    actorUserId: user.id,
    action: 'animal.trashed',
    entityType: 'animal',
    entityId: animal.id,
    metadata: {
      earTag: animal.earTag,
      name: animal.name,
      deletedAt: deletedAnimal.deletedAt,
      purgeAfter: deletedAnimal.purgeAfter,
    },
  });

  return deletedAnimal;
}

export async function restoreAnimal(animalId: string) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data, error } = await supabase
    .rpc('restore_animal_for_current_user', { target_animal_id: animalId })
    .single();

  if (error) {
    if (error.code === '42501' || error.message.includes('permission_denied')) {
      throw new Error('animal_restore_permission_denied');
    }
    if (error.message.includes('expired')) {
      throw new Error('animal_restore_expired');
    }
    if (error.message.includes('duplicate')) {
      throw new Error('animal_restore_duplicate');
    }
    if (error.message.includes('not_found')) {
      throw new Error('animal_restore_not_found');
    }
    throw new Error(error.message);
  }

  const animal = mapAnimal(data as AnimalRow);

  await recordAuditEvent({
    farmId: animal.farmId,
    actorUserId: user.id,
    action: 'animal.restored',
    entityType: 'animal',
    entityId: animal.id,
    metadata: {
      earTag: animal.earTag,
      name: animal.name,
    },
  });

  return animal;
}

export async function getAnimalDetailForFarm(
  farmId: string,
  animalId: string,
): Promise<AnimalDetail> {
  const animal = await getAnimalForFarm(farmId, animalId);

  if (!animal) {
    throw new Error('animal_not_found');
  }

  const safeLoad = async <T>(loader: () => Promise<T>, fallback: T) => {
    try {
      return await loader();
    } catch {
      return fallback;
    }
  };

  let birthHistoryRequest: ReturnType<typeof getBirthsForFarm> | undefined;
  const loadBirthHistory = () => {
    birthHistoryRequest ??= getBirthsForFarm(farmId);
    return birthHistoryRequest;
  };

  const [
    events,
    treatments,
    heats,
    breedingEvents,
    births,
    birthInfo,
    weightRecords,
    photos,
    documents,
    transactions,
    noteHistory,
    feedOverview,
    gestationEvents,
  ] = await Promise.all([
    safeLoad(() => getAnimalEventsForAnimal(farmId, animalId), []),
    safeLoad(() => getTreatmentsForAnimal(farmId, animalId), []),
    safeLoad(() => getHeatDetectionsForAnimal(farmId, animalId), []),
    safeLoad(() => getBreedingEventsForAnimal(farmId, animalId), []),
    safeLoad(async () => (await loadBirthHistory()).filter((birth) => birth.motherId === animalId), []),
    safeLoad(async () => {
      const sourceBirth = (await loadBirthHistory()).find((birth) => birth.offspring?.some((calf) => calf.animalId === animalId));
      const offspring = sourceBirth?.offspring?.find((calf) => calf.animalId === animalId);
      return sourceBirth && offspring ? { birth: sourceBirth, offspring } : null;
    }, null),
    safeLoad(() => getWeightRecordsForAnimal(farmId, animalId), []),
    safeLoad(() => getAnimalPhotosForAnimal(farmId, animalId), []),
    safeLoad(() => getDocumentsForAnimal(farmId, animalId), []),
    safeLoad(() => getTransactionsForAnimal(farmId, animalId), []),
    safeLoad(() => getAnimalNoteHistoryForAnimal(farmId, animalId), []),
    safeLoad(() => getAnimalFeedOverviewForAnimal(farmId, animalId), {
      assignments: [],
      lotAssignments: [],
      overrides: [],
      records: [],
      timeline: [],
    }),
    safeLoad(() => getGestationEventsForAnimal(farmId, animalId), []),
  ]);

  return {
    animal,
    events,
    photos,
    treatments,
    heatDetections: heats,
    breedingEvents,
    births,
    birthInfo,
    weightRecords,
    documents,
    transactions,
    noteHistory,
    feedOverview,
    gestationEvents,
  };
}

export async function getAnimalSummaryForFarm(farmId: string, customClient?: SupabaseClient): Promise<AnimalSummary> {
  const animals = await getAnimalsForFarm(farmId, customClient);

  return buildAnimalSummary(animals);
}

export function buildAnimalSummary(animals: Animal[]): AnimalSummary {
  return {
    total: animals.length,
    active: animals.filter((animal) => animal.status === 'active').length,
    female: animals.filter((animal) => animal.status === 'active' && animal.sex === 'female').length,
    male: animals.filter((animal) => animal.status === 'active' && animal.sex === 'male').length,
    sold: animals.filter((animal) => animal.status === 'sold').length,
    dead: animals.filter((animal) => animal.status === 'dead').length,
  };
}

export async function createAnimalForFarm(input: CreateAnimalInput) {
  const normalized = normalizeCreateAnimalInput(input);
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data, error } = await supabase
    .from('animals')
    .insert({
      farm_id: normalized.farmId,
      lot_id: normalized.lotId,
      ear_tag: normalized.earTag,
      name: normalized.name,
      sex: normalized.sex,
      breed: normalized.breed,
      birth_date: normalized.birthDate,
      entry_date: normalized.entryDate,
      exit_date: normalized.exitDate,
      status: normalized.status,
      origin: normalized.origin,
      mother_ear_tag: normalized.motherEarTag,
      notes: normalized.notes,
      ixp_status: normalized.ixpStatus || 'none',
      ixp_date: normalized.ixpDate || null,
      created_by: user.id,
    })
    .select(
      'id,farm_id,lot_id,ear_tag,name,sex,breed,birth_date,entry_date,exit_date,status,origin,mother_ear_tag,father_ear_tag,notes,ixp_status,ixp_date,created_by,created_at,updated_at',
    )
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('animal_ear_tag_duplicate');
    }

    throw new Error(error.message);
  }

  const animal = mapAnimal(data as AnimalRow);

  if (animal.notes !== null) {
    await createAnimalNoteVersion({
      farmId: animal.farmId,
      animalId: animal.id,
      note: animal.notes,
      source: input.auditSource === 'gandino' ? 'gandino' : 'manual',
      createdBy: user.id,
    });
  }

  await createAnimalEvent({
    animalId: animal.id,
    farmId: animal.farmId,
    type: 'created',
    notes: animal.notes,
    createdBy: user.id,
  });

  await recordAuditEvent({
    farmId: animal.farmId,
    actorUserId: user.id,
    action: input.auditSource === 'gandino' ? 'animal.created_by_gandino' : 'animal.created',
    entityType: 'animal',
    entityId: animal.id,
    metadata: {
      source: input.auditSource ?? 'manual',
      earTag: animal.earTag,
      status: animal.status,
    },
  });

  return animal;
}

export async function updateAnimal(input: UpdateAnimalInput) {
  const normalized = normalizeUpdateAnimalInput(input);
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data: existingData, error: existingError } = await supabase
    .from('animals')
    .select(
      'id,farm_id,lot_id,ear_tag,name,sex,breed,birth_date,entry_date,exit_date,status,origin,mother_ear_tag,father_ear_tag,notes,ixp_status,ixp_date,created_by,created_at,updated_at',
    )
    .eq('id', normalized.animalId)
    .maybeSingle();

  if (existingError) {
    throw new Error(existingError.message);
  }

  if (!existingData) {
    throw new Error('animal_not_found');
  }

  const existing = mapAnimal(existingData as AnimalRow);

  const { data, error } = await supabase
    .from('animals')
    .update({
      ear_tag: normalized.earTag,
      lot_id: normalized.lotId,
      name: normalized.name,
      sex: normalized.sex,
      breed: normalized.breed,
      birth_date: normalized.birthDate,
      entry_date: normalized.entryDate,
      exit_date: normalized.exitDate,
      status: normalized.status,
      origin: normalized.origin,
      mother_ear_tag: normalized.motherEarTag,
      notes: normalized.notes,
      ixp_status: normalized.ixpStatus ?? existing.ixpStatus,
      ixp_date: normalized.ixpDate ?? existing.ixpDate,
    })
    .eq('id', normalized.animalId)
    .select(
      'id,farm_id,lot_id,ear_tag,name,sex,breed,birth_date,entry_date,exit_date,status,origin,mother_ear_tag,father_ear_tag,notes,ixp_status,ixp_date,created_by,created_at,updated_at',
    )
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('animal_ear_tag_duplicate');
    }

    throw new Error(error.message);
  }

  const animal = mapAnimal(data as AnimalRow);
  const statusChanged = existing.status !== animal.status;

  if (existing.notes !== animal.notes) {
    await createAnimalNoteVersion({
      farmId: animal.farmId,
      animalId: animal.id,
      note: animal.notes,
      source: 'manual',
      createdBy: user.id,
    });
  }

  await createAnimalEvent({
    animalId: animal.id,
    farmId: animal.farmId,
    type: statusChanged ? 'status_changed' : 'updated',
    notes: statusChanged
      ? `${existing.status} -> ${animal.status}`
      : null,
    createdBy: user.id,
  });

  await recordAuditEvent({
    farmId: animal.farmId,
    actorUserId: user.id,
    action: statusChanged ? 'animal.status_changed' : 'animal.updated',
    entityType: 'animal',
    entityId: animal.id,
    metadata: {
      earTag: animal.earTag,
      previousStatus: existing.status,
      status: animal.status,
    },
  });

  return animal;
}

export async function updateAnimalProfileFieldsForFarm(input: {
  farmId: string;
  animalId: string;
  fields: UpdateAnimalProfileFields;
  source: 'gandino';
}) {
  await assertCurrentUserCanEditFarmData(input.farmId);
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data: existingData, error: existingError } = await supabase
    .from('animals')
    .select('id,farm_id,lot_id,ear_tag,name,sex,breed,birth_date,entry_date,exit_date,status,origin,mother_ear_tag,father_ear_tag,notes,ixp_status,ixp_date,created_by,created_at,updated_at')
    .eq('farm_id', input.farmId)
    .eq('id', input.animalId)
    .is('deleted_at', null)
    .maybeSingle();
  if (existingError) throw new Error(existingError.message);
  if (!existingData) throw new Error('animal_not_found');

  const existing = mapAnimal(existingData as AnimalRow);
  const updateData: Record<string, unknown> = {};
  const fields = input.fields;
  const normalizeOptionalText = (value: string | null, max: number, code: string) => {
    if (value === null) return null;
    const normalized = value.trim();
    if (normalized.length > max) throw new Error(code);
    return normalized || null;
  };
  const normalizeProfileDate = (value: string | null, code: string) => {
    if (value === null) return null;
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      throw new Error(code);
    }
    return value;
  };

  if (fields.earTag !== undefined) {
    const earTag = fields.earTag.trim();
    if (!earTag || earTag.length > 80) throw new Error('animal_ear_tag_required');
    updateData.ear_tag = earTag;
  }
  if (fields.name !== undefined) updateData.name = normalizeOptionalText(fields.name, 120, 'animal_name_invalid');
  if (fields.sex !== undefined) {
    if (!animalSexes.includes(fields.sex)) throw new Error('animal_sex_invalid');
    updateData.sex = fields.sex;
  }
  if (fields.breed !== undefined) updateData.breed = normalizeOptionalText(fields.breed, 120, 'animal_breed_invalid');
  if (fields.birthDate !== undefined) updateData.birth_date = normalizeProfileDate(fields.birthDate, 'animal_birth_date_invalid');
  if (fields.entryDate !== undefined) updateData.entry_date = normalizeProfileDate(fields.entryDate, 'animal_entry_date_invalid');
  if (fields.exitDate !== undefined) updateData.exit_date = normalizeProfileDate(fields.exitDate, 'animal_exit_date_invalid');
  if (fields.origin !== undefined) updateData.origin = normalizeOptionalText(fields.origin, 160, 'animal_origin_invalid');
  if (fields.ixpStatus !== undefined) {
    if (!animalIxpStatuses.includes(fields.ixpStatus)) throw new Error('animal_ixp_status_invalid');
    updateData.ixp_status = fields.ixpStatus;
  }
  if (fields.ixpDate !== undefined) updateData.ixp_date = normalizeProfileDate(fields.ixpDate, 'animal_date_invalid');
  if (Object.keys(updateData).length === 0) throw new Error('animal_update_empty');

  const entryDate = fields.entryDate !== undefined ? updateData.entry_date as string | null : existing.entryDate;
  const exitDate = fields.exitDate !== undefined ? updateData.exit_date as string | null : existing.exitDate;
  if (entryDate && exitDate && exitDate < entryDate) throw new Error('animal_exit_before_entry');
  const birthDate = fields.birthDate !== undefined ? updateData.birth_date as string | null : existing.birthDate;
  const today = getTodayInMadrid();
  if (birthDate && birthDate > today) throw new Error('animal_birth_date_invalid');
  if (entryDate && entryDate > today) throw new Error('animal_entry_date_invalid');

  const { data, error } = await supabase
    .from('animals')
    .update(updateData)
    .eq('farm_id', input.farmId)
    .eq('id', input.animalId)
    .is('deleted_at', null)
    .select('id,farm_id,lot_id,ear_tag,name,sex,breed,birth_date,entry_date,exit_date,status,origin,mother_ear_tag,father_ear_tag,notes,ixp_status,ixp_date,created_by,created_at,updated_at')
    .single();
  if (error) {
    if (error.code === '23505') throw new Error('animal_ear_tag_duplicate');
    throw new Error(error.message);
  }

  const animal = mapAnimal(data as AnimalRow);
  await createAnimalEvent({
    animalId: animal.id,
    farmId: animal.farmId,
    type: 'updated',
    createdBy: user.id,
  });
  await recordAuditEvent({
    farmId: animal.farmId,
    actorUserId: user.id,
    action: 'animal.updated_by_gandino',
    entityType: 'animal',
    entityId: animal.id,
    metadata: {
      source: input.source,
      earTag: animal.earTag,
      changedFields: Object.keys(updateData),
    },
  });
  return animal;
}

function normalizeLotEffectiveDate(value?: string | null) {
  if (!value?.trim()) return new Date().toISOString();
  const normalized = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) throw new Error('lot_move_date_invalid');
  const parsed = new Date(`${normalized}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== normalized) throw new Error('lot_move_date_invalid');
  return parsed.toISOString();
}

async function assignAnimalLotsAtomic(input: {
  farmId: string; animalIds: string[]; lotIds: string[];
  mode: 'add' | 'move' | 'update' | 'clear'; joinedAt?: string | null;
}) {
  const supabase = await createClient();
  await getAuthenticatedUser(supabase);
  const animalIds = [...new Set(input.animalIds.map((id) => id.trim()).filter(Boolean))];
  if (animalIds.length === 0) throw new Error('animal_selection_required');
  const { error } = await supabase.rpc('assign_animal_lots_atomic', {
    p_farm_id: input.farmId,
    p_animal_ids: animalIds,
    p_lot_ids: [...new Set(input.lotIds.map((id) => id.trim()).filter(Boolean))],
    p_mode: input.mode,
    p_effective_date: normalizeLotEffectiveDate(input.joinedAt),
  });
  if (error) throw new Error(error.message);
}

export async function assignAnimalsToLot(input: {
  farmId: string; animalIds: string[]; lotId: string | null; joinedAt?: string | null;
}) {
  await assignAnimalLotsAtomic({ ...input, lotIds: input.lotId ? [input.lotId] : [], mode: input.lotId ? 'add' : 'clear' });
}

export async function moveAnimalsToLot(input: {
  farmId: string; animalIds: string[]; lotId: string; joinedAt?: string | null;
}) {
  await assignAnimalLotsAtomic({ ...input, lotIds: [input.lotId], mode: 'move' });
}

export async function updateAnimalLotMemberships(input: {
  farmId: string; animalId: string; lotIds: string[];
}) {
  await assignAnimalLotsAtomic({ ...input, animalIds: [input.animalId], mode: 'update' });
}
