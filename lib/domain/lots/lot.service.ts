import { cache } from 'react';
import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { normalizeCreateLotInput, normalizeUpdateLotInput } from '@/lib/domain/lots/lot.schema';
import { countActiveAnimalsByLot } from '@/lib/domain/lots/lot-count.rules';
import type {
  ActiveLotMembership,
  CreateLotInput,
  Lot,
  LotPurpose,
  LotStatus,
  UpdateLotInput,
} from '@/lib/domain/lots/lot.types';
import { createClient } from '@/lib/supabase/server';
import { selectAllPages } from '@/lib/supabase/select-all-pages';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type LotRow = {
  id: string;
  farm_id: string;
  name: string;
  purpose: LotPurpose;
  management_family: Lot['managementFamily'];
  description: string | null;
  status: LotStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type LotMembershipRow = {
  id: string;
  farm_id: string;
  lot_id: string;
  animal_id: string;
  joined_at: string;
  lots: {
    name: string;
    purpose: LotPurpose;
    management_family: Lot['managementFamily'];
  } | null;
};

function mapLot(row: LotRow, activeAnimalCount?: number): Lot {
  return {
    id: row.id,
    farmId: row.farm_id,
    name: row.name,
    purpose: row.purpose,
    managementFamily: row.management_family,
    description: row.description,
    status: row.status,
    activeAnimalCount,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapActiveLotMembership(row: LotMembershipRow): ActiveLotMembership {
  return {
    id: row.id,
    farmId: row.farm_id,
    lotId: row.lot_id,
    animalId: row.animal_id,
    joinedAt: row.joined_at,
    lotName: row.lots?.name ?? '',
    lotPurpose: row.lots?.purpose ?? 'other',
    lotManagementFamily: row.lots?.management_family ?? 'other',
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

async function fetchLotsForFarm(farmId: string, supabase: SupabaseClient, customClient?: SupabaseClient) {
  const [{ data, error }, memberships, activeAnimals] = await Promise.all([
    supabase
    .from('lots')
    .select('id,farm_id,name,purpose,management_family,description,status,created_by,created_at,updated_at')
    .eq('farm_id', farmId)
      .order('created_at', { ascending: false }),
    getActiveLotMembershipsForFarm(farmId, customClient),
    selectAllPages<{ id: string }>(async (from, to) => {
      const { data, error } = await supabase
        .from('animals')
        .select('id')
        .eq('farm_id', farmId)
        .eq('status', 'active')
        .is('deleted_at', null)
        .order('id', { ascending: true })
        .range(from, to);
      return { data, error };
    }),
  ]);

  if (error) {
    throw new Error(error.message);
  }

  const countByLotId = countActiveAnimalsByLot(memberships, new Set(activeAnimals.map((animal) => animal.id)));

  return ((data ?? []) as LotRow[]).map((row) => mapLot(row, countByLotId.get(row.id) ?? 0));
}

const getLotsForFarmCached = cache(async (farmId: string) => {
  const supabase = await createClient();
  return fetchLotsForFarm(farmId, supabase);
});

export async function getLotsForFarm(farmId: string, customClient?: SupabaseClient) {
  if (!customClient) {
    return getLotsForFarmCached(farmId);
  }
  return fetchLotsForFarm(farmId, customClient, customClient);
}

export async function getActiveLotMembershipsForFarm(farmId: string, customClient?: SupabaseClient) {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('animal_lot_memberships')
    .select('id,farm_id,lot_id,animal_id,joined_at,lots(name,purpose,management_family)')
    .eq('farm_id', farmId)
    .is('left_at', null)
    .order('joined_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as unknown as LotMembershipRow[]).map(mapActiveLotMembership);
}

async function closeActiveMembershipsForLot(farmId: string, lotId: string, supabase: SupabaseClient) {
  const leftAt = new Date().toISOString();
  const { error: membershipError } = await supabase
    .from('animal_lot_memberships')
    .update({ left_at: leftAt })
    .eq('farm_id', farmId)
    .eq('lot_id', lotId)
    .is('left_at', null);

  if (membershipError) {
    throw new Error(membershipError.message);
  }

  const { error: animalError } = await supabase
    .from('animals')
    .update({ lot_id: null })
    .eq('farm_id', farmId)
    .eq('lot_id', lotId);

  if (animalError) {
    throw new Error(animalError.message);
  }
}

export async function getLotMembershipHistoryForFarm(farmId: string, customClient?: SupabaseClient) {
  const client = customClient ?? await createClient();
  const rows = await selectAllPages<Record<string, unknown>>((from, to) => client.from('animal_lot_memberships')
    .select('id,lot_id,animal_id,joined_at,left_at').eq('farm_id', farmId)
    .order('joined_at', { ascending: true }).order('id', { ascending: true }).range(from, to));
  return rows.map((row) => ({
    id: String(row.id), lotId: String(row.lot_id), animalId: String(row.animal_id),
    joinedAt: String(row.joined_at), leftAt: row.left_at as string | null,
  }));
}

export async function updateLotForFarm(input: UpdateLotInput) {
  const normalized = normalizeUpdateLotInput(input);
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data: existing, error: existingError } = await supabase
    .from('lots')
    .select('id,farm_id,name,purpose,management_family,description,status,created_by,created_at,updated_at')
    .eq('farm_id', normalized.farmId)
    .eq('id', normalized.lotId)
    .maybeSingle();

  if (existingError) {
    throw new Error(existingError.message);
  }

  if (!existing) {
    throw new Error('lot_not_found');
  }

  const { data, error } = await supabase
    .from('lots')
    .update({
      name: normalized.name,
      purpose: normalized.purpose,
      management_family: normalized.managementFamily,
      description: normalized.description,
      status: normalized.status,
    })
    .eq('farm_id', normalized.farmId)
    .eq('id', normalized.lotId)
    .select('id,farm_id,name,purpose,management_family,description,status,created_by,created_at,updated_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('lot_duplicate');
    }

    throw new Error(error.message);
  }

  const lot = mapLot(data as LotRow);

  if (lot.status === 'archived' && existing.status !== 'archived') {
    await closeActiveMembershipsForLot(normalized.farmId, normalized.lotId, supabase);
  }

  await recordAuditEvent({
    farmId: lot.farmId,
    actorUserId: user.id,
    action: lot.status === 'archived' ? 'lot.archived' : 'lot.updated',
    entityType: 'lot',
    entityId: lot.id,
    metadata: {
      name: lot.name,
      purpose: lot.purpose,
      previousStatus: existing.status,
      status: lot.status,
    },
  });

  return lot;
}

export async function deleteLotForFarm(input: { farmId: string; lotId: string }) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data: lot, error: lotError } = await supabase
    .from('lots')
    .select('id,farm_id,name,purpose,management_family,description,status,created_by,created_at,updated_at')
    .eq('farm_id', input.farmId)
    .eq('id', input.lotId)
    .maybeSingle();

  if (lotError) {
    throw new Error(lotError.message);
  }

  if (!lot) {
    throw new Error('lot_not_found');
  }

  const { count, error: membershipError } = await supabase
    .from('animal_lot_memberships')
    .select('id', { count: 'exact', head: true })
    .eq('farm_id', input.farmId)
    .eq('lot_id', input.lotId);

  if (membershipError) {
    throw new Error(membershipError.message);
  }

  if ((count ?? 0) > 0) {
    throw new Error('lot_has_history');
  }

  const { error } = await supabase
    .from('lots')
    .delete()
    .eq('farm_id', input.farmId)
    .eq('id', input.lotId);

  if (error) {
    throw new Error(error.message);
  }

  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: user.id,
    action: 'lot.deleted',
    entityType: 'lot',
    entityId: input.lotId,
    metadata: { name: (lot as LotRow).name },
  });
}

export async function createLotForFarm(input: CreateLotInput) {
  const normalized = normalizeCreateLotInput(input);
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data, error } = await supabase
    .from('lots')
    .insert({
      farm_id: normalized.farmId,
      name: normalized.name,
      purpose: normalized.purpose,
      management_family: normalized.managementFamily,
      description: normalized.description,
      created_by: user.id,
    })
    .select('id,farm_id,name,purpose,management_family,description,status,created_by,created_at,updated_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('lot_duplicate');
    }

    throw new Error(error.message);
  }

  const lot = mapLot(data as LotRow);

  await recordAuditEvent({
    farmId: lot.farmId,
    actorUserId: user.id,
    action: 'lot.created',
    entityType: 'lot',
    entityId: lot.id,
    metadata: {
      name: lot.name,
      purpose: lot.purpose,
    },
  });

  return lot;
}
