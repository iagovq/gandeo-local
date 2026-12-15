import { createClient } from '@/lib/supabase/server';
import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { cache } from 'react';
import { selectAllPages } from '@/lib/supabase/select-all-pages';
import type {
  WeightRecord,
  WeightRecordWithAnimal,
  CreateWeightInput,
  UpdateWeightInput,
  WeightTrend,
  ADGCalculation,
} from '@/lib/domain/weight/weight.types';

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

function getAnimalRelation(value: unknown) {
  if (Array.isArray(value)) {
    return value[0] as Record<string, unknown> | undefined;
  }

  return value as Record<string, unknown> | null | undefined;
}

function mapWeight(row: Record<string, unknown>): WeightRecord {
  return {
    id: row.id as string,
    farmId: row.farm_id as string,
    animalId: row.animal_id as string,
    weightKg: Number(row.weight_kg),
    weightDate: row.weight_date as string,
    source: row.source as WeightRecord['source'],
    notes: row.notes as string | null,
    createdBy: row.created_by as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export const getWeightRecordsForFarm = cache(async (farmId: string, customClient?: SupabaseClient): Promise<WeightRecordWithAnimal[]> => {
  const supabase = customClient ?? await createClient();
  const data = await selectAllPages<Record<string, unknown>>((from, to) => supabase
    .from('weight_records')
    .select(`
      *,
      animal:animals!weight_records_animal_farm_fk (ear_tag, name, sex)
    `)
    .eq('farm_id', farmId)
    .order('weight_date', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false }).range(from, to));

  return (data ?? []).map((r: Record<string, unknown>) => {
    const weight = mapWeight(r);
    const animalRaw = getAnimalRelation(r.animal);
    const animal = animalRaw
      ? {
          earTag: animalRaw.ear_tag as string,
          name: animalRaw.name as string | null,
          sex: animalRaw.sex as string,
        }
      : { earTag: '', name: null, sex: 'unknown' };
    return { ...weight, animal };
  });
});

export const getWeightRecordsForAnimal = cache(async (farmId: string, animalId: string): Promise<WeightRecord[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('weight_records')
    .select('*')
    .eq('farm_id', farmId)
    .eq('animal_id', animalId)
    .order('weight_date', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []).map(mapWeight);
});

export async function createWeightRecord(
  farmId: string,
  input: CreateWeightInput,
): Promise<WeightRecord> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data, error } = await supabase
    .from('weight_records')
    .insert({
      farm_id: farmId,
      animal_id: input.animalId,
      weight_kg: input.weightKg,
      weight_date: input.weightDate,
      source: input.source ?? 'manual',
      notes: input.notes ?? null,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  const weight = mapWeight(data);
  await recordAuditEvent({
    farmId,
    actorUserId: user.id,
    action: 'weight_record.created',
    entityType: 'weight_record',
    entityId: weight.id,
    metadata: {
      animalId: weight.animalId,
      weightDate: weight.weightDate,
      weightKg: weight.weightKg,
      source: input.auditSource ?? 'manual',
    },
  });
  return weight;
}

export async function findExactWeightRecord(
  farmId: string,
  animalId: string,
  weightDate: string,
  weightKg: number,
): Promise<WeightRecord | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('weight_records')
    .select('*')
    .eq('farm_id', farmId)
    .eq('animal_id', animalId)
    .eq('weight_date', weightDate)
    .eq('weight_kg', weightKg)
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ? mapWeight(data) : null;
}

export async function updateWeightRecord(
  farmId: string,
  recordId: string,
  input: UpdateWeightInput,
): Promise<WeightRecord> {
  const supabase = await createClient();
  const updateData: Record<string, unknown> = {};

  if (input.animalId) updateData.animal_id = input.animalId;
  if (input.weightKg !== undefined) updateData.weight_kg = input.weightKg;
  if (input.weightDate) updateData.weight_date = input.weightDate;
  if (input.source) updateData.source = input.source;
  if (input.notes !== undefined) updateData.notes = input.notes ?? null;

  const { data, error } = await supabase
    .from('weight_records')
    .update(updateData)
    .eq('id', recordId)
    .eq('farm_id', farmId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapWeight(data);
}

export async function deleteWeightRecord(farmId: string, recordId: string): Promise<void> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data: record, error: recordError } = await supabase
    .from('weight_records')
    .select('id,animal_id,weight_kg,weight_date')
    .eq('id', recordId)
    .eq('farm_id', farmId)
    .maybeSingle();

  if (recordError) throw new Error(recordError.message);
  if (!record) throw new Error('weight_record_not_found');

  const { data: deletedRecord, error } = await supabase
    .from('weight_records')
    .delete()
    .eq('id', recordId)
    .eq('farm_id', farmId)
    .select('id')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!deletedRecord) throw new Error('weight_record_delete_not_allowed');

  await recordAuditEvent({
    farmId,
    actorUserId: user.id,
    action: 'weight_record.deleted',
    entityType: 'weight_record',
    entityId: recordId,
    metadata: {
      animalId: record.animal_id,
      weightKg: record.weight_kg,
      weightDate: record.weight_date,
    },
  });
}

export const getWeightTrends = cache(async (farmId: string, customClient?: SupabaseClient): Promise<WeightTrend[]> => {
  const records = await getWeightRecordsForFarm(farmId, customClient);
  const byAnimal = new Map<string, WeightRecordWithAnimal[]>();

  for (const record of records) {
    const list = byAnimal.get(record.animalId);
    if (!list) {
      byAnimal.set(record.animalId, [record]);
    } else if (list.length < 2) {
      list.push(record);
    }
  }

  return Array.from(byAnimal.entries()).map(([animalId, recs]) => {
    const latest = recs[0];
    const previous = recs[1] ?? null;
    const changeKg = previous ? latest.weightKg - previous.weightKg : null;
    const changePercent = previous && previous.weightKg !== 0 ? (changeKg! / previous.weightKg) * 100 : null;

    return {
      recordId: latest.id,
      animalId,
      earTag: latest.animal.earTag || animalId.slice(0, 8),
      name: latest.animal.name ?? null,
      latestWeight: latest.weightKg,
      latestDate: latest.weightDate,
      previousWeight: previous?.weightKg ?? null,
      previousDate: previous?.weightDate ?? null,
      changeKg,
      changePercent,
    };
  });
});

export const calculateADG = cache(async (
  farmId: string,
  animalId: string,
  startDate?: string,
  endDate?: string,
): Promise<ADGCalculation | null> => {
  const supabase = await createClient();

  let query = supabase
    .from('weight_records')
    .select('*')
    .eq('farm_id', farmId)
    .eq('animal_id', animalId)
    .order('weight_date', { ascending: true });

  if (startDate) query = query.gte('weight_date', startDate);
  if (endDate) query = query.lte('weight_date', endDate);

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const records = (data ?? []).map(mapWeight);
  if (records.length < 2) return null;

  const start = records[0];
  const end = records[records.length - 1];

  const startD = new Date(start.weightDate);
  const endD = new Date(end.weightDate);
  const daysElapsed = Math.max(1, Math.round((endD.getTime() - startD.getTime()) / (1000 * 60 * 60 * 24)));
  const totalGain = end.weightKg - start.weightKg;

  const { data: animalData } = await supabase
    .from('animals')
    .select('ear_tag')
    .eq('id', animalId)
    .eq('farm_id', farmId)
    .single();

  return {
    animalId,
    earTag: animalData?.ear_tag ?? animalId.slice(0, 8),
    startWeight: start.weightKg,
    startDate: start.weightDate,
    endWeight: end.weightKg,
    endDate: end.weightDate,
    daysElapsed,
    totalGain,
    adg: totalGain / daysElapsed,
  };
});
