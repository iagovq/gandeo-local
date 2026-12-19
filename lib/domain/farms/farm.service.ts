import { createClient } from '@/lib/supabase/server';
import { cache } from 'react';
import {
  validateCreateFarmInput,
  validateInviteFarmMemberInput,
  validateUpdateFarmInput,
} from '@/lib/domain/farms/farm.rules';
import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import type {
  CreateFarmInput,
  ChangeFarmProductionTypeInput,
  CurrentUserFarm,
  DeletedFarm,
  FarmInvitation,
  FarmInvitationDelivery,
  FarmInvitationRole,
  FarmRole,
  FarmType,
  FarmMemberWithProfile,
  FarmWorkspaceOverview,
  InviteFarmMemberInput,
  TrashFarmInput,
  UpdateFarmInput,
  UserProfile,
} from '@/lib/domain/farms/farm.types';
import type { FarmProductionSettings } from '@/lib/domain/production-profile/production-profile.types';
import { getDefaultProductionSettings } from '@/lib/domain/production-profile/production-profile.rules';
import type { AnimalSex, AnimalStatus } from '@/lib/domain/animals/animal.types';
import type { AlertPriority } from '@/lib/domain/alerts/alerts.types';
import type { DocumentStatus } from '@/lib/domain/documents/document.types';
import type { TransactionStatus, TransactionType } from '@/lib/domain/transactions/transaction.types';
import type { Locale } from '@/lib/i18n/config';
import { normalizePreferredLocale } from '@/lib/i18n/preferred-locale';
import { getFarmCapabilities } from '@/lib/domain/farms/farm-permissions';
import { resolveSubsidyTerritory } from '@/lib/domain/subsidy-radar/subsidy-radar.territory';
import { getCurrentUser } from '@/lib/auth/current-user';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type ProfileRow = {
  id: string;
  email: string;
  full_name: string | null;
  preferred_locale: string;
  created_at: string;
  updated_at: string;
};

type FarmRow = {
  id: string;
  name: string;
  rega: string | null;
  province: string | null;
  province_code?: string | null;
  municipality: string | null;
  municipality_code?: string | null;
  island_code?: string | null;
  farm_type: FarmType;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type FarmProductionSettingsRow = {
  farm_id: string;
  dairy_processing_enabled: boolean;
  milk_recording_mode: FarmProductionSettings['milkRecordingMode'];
  default_milk_unit: FarmProductionSettings['defaultMilkUnit'];
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
};

type FarmMembershipRow = {
  role: FarmRole;
  farms: FarmRow | FarmRow[] | null;
};

type CreatedFarmRow = FarmRow & {
  member_role: FarmRole;
};

type FarmMemberRpcRow = {
  id: string;
  farm_id: string;
  user_id: string;
  email: string | null;
  full_name: string | null;
  role: FarmRole;
  created_at: string;
};

type FarmInvitationRpcRow = {
  id: string;
  farm_id: string;
  email: string;
  role: FarmInvitationRole;
  status: FarmInvitation['status'];
  invited_by: string;
  accepted_by: string | null;
  created_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  expires_at: string;
};

type FarmInvitationDeliveryRow = FarmInvitationRpcRow & {
  farms: { name: string } | { name: string }[] | null;
};

type DeletedFarmRpcRow = {
  id: string;
  name: string;
  deleted_at: string;
  purge_after: string;
};

type WorkspaceAnimalRow = {
  id: string;
  sex: AnimalSex;
  status: AnimalStatus;
  updated_at: string;
};

type WorkspaceDocumentRow = {
  id: string;
  status: DocumentStatus;
  updated_at: string;
};

type WorkspaceTransactionRow = {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  total_amount: string | null;
  date: string | null;
  updated_at: string;
};

type WorkspaceAlertRow = {
  id: string;
  priority: AlertPriority;
  resolved_at: string | null;
  updated_at: string;
};

function mapProfile(row: ProfileRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    preferredLocale: normalizePreferredLocale(row.preferred_locale) ?? 'es',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapFarm(row: FarmRow, role: FarmRole): CurrentUserFarm {
  return {
    id: row.id,
    name: row.name,
    rega: row.rega,
    province: row.province,
    provinceCode: row.province_code ?? null,
    municipality: row.municipality,
    municipalityCode: row.municipality_code ?? null,
    islandCode: row.island_code ?? null,
    farmType: row.farm_type,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    role,
  };
}

function mapFarmProductionSettings(row: FarmProductionSettingsRow): FarmProductionSettings {
  return {
    farmId: row.farm_id,
    dairyProcessingEnabled: row.dairy_processing_enabled,
    milkRecordingMode: row.milk_recording_mode,
    defaultMilkUnit: row.default_milk_unit,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapFarmMember(row: FarmMemberRpcRow): FarmMemberWithProfile {
  return {
    id: row.id,
    farmId: row.farm_id,
    userId: row.user_id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    createdAt: row.created_at,
  };
}

function mapFarmInvitation(row: FarmInvitationRpcRow): FarmInvitation {
  return {
    id: row.id,
    farmId: row.farm_id,
    email: row.email,
    role: row.role,
    status: row.status,
    invitedBy: row.invited_by,
    acceptedBy: row.accepted_by,
    createdAt: row.created_at,
    acceptedAt: row.accepted_at,
    revokedAt: row.revoked_at,
    expiresAt: row.expires_at,
  };
}

function mapFarmInvitationDelivery(
  row: FarmInvitationDeliveryRow,
  inviterName: string,
): FarmInvitationDelivery {
  const farm = Array.isArray(row.farms) ? row.farms[0] : row.farms;
  if (!farm) throw new Error('farm_invite_farm_not_found');
  return {
    ...mapFarmInvitation(row),
    farmName: farm.name,
    inviterName,
  };
}

function mapDeletedFarm(row: DeletedFarmRpcRow): DeletedFarm {
  return {
    id: row.id,
    name: row.name,
    deletedAt: row.deleted_at,
    purgeAfter: row.purge_after,
  };
}

function getFarmRelation(row: FarmMembershipRow) {
  return Array.isArray(row.farms) ? row.farms[0] : row.farms;
}

async function getAuthenticatedUser(supabase: SupabaseClient) {
  void supabase;
  return getCurrentUser();
}

export async function assertCurrentUserCanEditFarmData(farmId: string) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data, error } = await supabase
    .from('farm_members')
    .select('role')
    .eq('farm_id', farmId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data || !getFarmCapabilities(data.role as FarmRole).canEditFarmData) {
    throw new Error('farm_permission_denied');
  }

  return data.role as FarmRole;
}

export async function assertCurrentUserCanDeleteFarmData(farmId: string) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data, error } = await supabase
    .from('farm_members')
    .select('role')
    .eq('farm_id', farmId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data || !getFarmCapabilities(data.role as FarmRole).canDeleteFarmData) {
    throw new Error('farm_permission_denied');
  }

  return data.role as FarmRole;
}

export async function getCurrentUserProfile() {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data, error } = await supabase
    .from('profiles')
    .select('id,email,full_name,preferred_locale,created_at,updated_at')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? mapProfile(data as ProfileRow) : null;
}

export const ensureCurrentUserProfile = cache(async () => {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data: existingProfile, error: selectError } = await supabase
    .from('profiles')
    .select('id,email,full_name,preferred_locale,created_at,updated_at')
    .eq('id', user.id)
    .maybeSingle();

  if (selectError) {
    throw new Error(selectError.message);
  }

  if (existingProfile) {
    if (process.env.GANDEO_LOCAL !== '1') {
      await acceptCurrentUserFarmInvitations(supabase).catch(() => 0);
    }
    return mapProfile(existingProfile as ProfileRow);
  }

  if (!user.email) {
    throw new Error('El usuario autenticado no tiene email asociado.');
  }

  const { data: createdProfile, error: insertError } = await supabase
    .from('profiles')
    .insert({
      id: user.id,
      email: user.email,
      full_name: user.user_metadata?.full_name ?? null,
    })
    .select('id,email,full_name,preferred_locale,created_at,updated_at')
    .single();

  if (insertError) {
    throw new Error(insertError.message);
  }

  await acceptCurrentUserFarmInvitations(supabase).catch(() => 0);

  return mapProfile(createdProfile as ProfileRow);
});

export async function getPreferredLocaleForUser(
  supabase: SupabaseClient,
  userId: string,
): Promise<Locale> {
  const { data, error } = await supabase
    .from('profiles')
    .select('preferred_locale')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return normalizePreferredLocale(data?.preferred_locale) ?? 'es';
}

export async function updateCurrentUserPreferredLocale(locale: Locale) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { error } = await supabase
    .from('profiles')
    .update({ preferred_locale: locale })
    .eq('id', user.id);

  if (error) {
    throw new Error(error.message);
  }
}

async function acceptCurrentUserFarmInvitations(supabase: SupabaseClient) {
  const { error } = await supabase.rpc('accept_current_user_farm_invitations');

  if (error && error.code !== '42883') {
    throw new Error(error.message);
  }

  return 0;
}

export const getCurrentUserFarms = cache(async () => {
  await ensureCurrentUserProfile();
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const [{ data, error }, supportResult] = await Promise.all([
    supabase.from('farm_members').select('role, farms(id,name,rega,province,province_code,municipality,municipality_code,island_code,farm_type,created_by,created_at,updated_at)').eq('user_id', user.id),
    process.env.GANDEO_LOCAL === '1'
      ? Promise.resolve({ data: [] as FarmRow[], error: null })
      : supabase.rpc('list_active_support_farms'),
  ]);

  if (error) {
    throw new Error(error.message);
  }

  const memberFarms = ((data ?? []) as FarmMembershipRow[])
    .map((membership) => {
      const farm = getFarmRelation(membership);
      return farm ? mapFarm(farm, membership.role) : null;
    })
    .filter((farm): farm is CurrentUserFarm => farm !== null);
  const existingIds = new Set(memberFarms.map((farm) => farm.id));
  const supportFarms = ((supportResult.data ?? []) as FarmRow[])
    .filter((farm) => !existingIds.has(farm.id))
    .map((farm) => ({ ...mapFarm(farm, 'viewer'), supportMode: true }));
  return [...memberFarms, ...supportFarms];
});

export function selectCurrentUserFarm(
  farms: CurrentUserFarm[],
  requestedFarmId?: string | null,
) {
  const normalizedFarmId = requestedFarmId?.trim();

  if (!normalizedFarmId) {
    return farms[0] ?? null;
  }

  return farms.find((farm) => farm.id === normalizedFarmId) ?? null;
}

export async function createFarmForCurrentUser(input: CreateFarmInput) {
  const normalized = validateCreateFarmInput(input);
  const supabase = await createClient();

  await ensureCurrentUserProfile();

  const { data, error } = await supabase
    .rpc('create_farm_for_current_user', {
      farm_name: normalized.name,
      farm_province: normalized.province,
      farm_municipality: normalized.municipality,
      farm_rega: normalized.rega,
      farm_type_input: normalized.farmType,
      farm_dairy_processing_enabled: normalized.dairyProcessingEnabled,
    })
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const createdFarm = data as CreatedFarmRow;
  const territory = resolveSubsidyTerritory({ province: normalized.province, provinceCode: normalized.provinceCode });
  const { data: enrichedFarm, error: territoryError } = await supabase
    .from('farms')
    .update({ province_code: territory?.provinceCode ?? null, municipality_code: normalized.municipalityCode, island_code: normalized.islandCode })
    .eq('id', createdFarm.id)
    .select('id,name,rega,province,province_code,municipality,municipality_code,island_code,farm_type,created_by,created_at,updated_at')
    .single();
  if (territoryError) throw new Error(territoryError.message);
  return mapFarm(enrichedFarm as FarmRow, createdFarm.member_role);
}

export async function getFarmProductionSettings(
  farmId: string,
  farmType: FarmType,
  customClient?: SupabaseClient,
): Promise<FarmProductionSettings> {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('farm_production_settings')
    .select('farm_id,dairy_processing_enabled,milk_recording_mode,default_milk_unit,created_by,updated_by,created_at,updated_at')
    .eq('farm_id', farmId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data
    ? mapFarmProductionSettings(data as FarmProductionSettingsRow)
    : { farmId, ...getDefaultProductionSettings(farmType) };
}

export async function changeFarmProductionType(
  input: ChangeFarmProductionTypeInput,
) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc('change_farm_production_type', {
      target_farm_id: input.farmId,
      new_farm_type: input.farmType,
      dairy_processing_enabled: input.dairyProcessingEnabled,
      impact_confirmed: input.impactConfirmed,
    })
    .single();

  if (error) throw new Error(error.message);
  return data as {
    farm_id: string;
    farm_type: FarmType;
    processing_enabled: boolean;
  };
}

export async function updateFarmForCurrentUser(input: UpdateFarmInput) {
  const normalized = validateUpdateFarmInput(input);
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data: previous, error: previousError } = await supabase
    .from('farms')
    .select('id,name,rega,province,province_code,municipality,municipality_code,island_code,farm_type,created_by,created_at,updated_at')
    .eq('id', normalized.farmId)
    .single();

  if (previousError) {
    throw new Error(previousError.code === 'PGRST116' ? 'farm_update_not_found' : previousError.message);
  }

  const changedFields = (['name', 'rega', 'province', 'municipality'] as const).filter(
    (field) => previous[field] !== normalized[field],
  );
  const territory = resolveSubsidyTerritory({ province: normalized.province, provinceCode: normalized.provinceCode });
  const { data, error } = await supabase
    .from('farms')
    .update({
      name: normalized.name,
      rega: normalized.rega,
      province: normalized.province,
      province_code: territory?.provinceCode ?? null,
      municipality: normalized.municipality,
      municipality_code: normalized.municipalityCode,
      island_code: normalized.islandCode,
    })
    .eq('id', normalized.farmId)
    .select('id,name,rega,province,province_code,municipality,municipality_code,island_code,farm_type,created_by,created_at,updated_at')
    .single();

  if (error) {
    if (error.code === 'PGRST116' || error.code === '42501') {
      throw new Error('farm_update_permission_denied');
    }
    throw new Error(error.message);
  }

  await recordAuditEvent({
    farmId: normalized.farmId,
    actorUserId: user.id,
    action: 'farm.updated',
    entityType: 'farm',
    entityId: normalized.farmId,
    metadata: { changedFields },
  });
  const { data: membership } = await supabase.from('farm_members').select('role')
    .eq('farm_id', normalized.farmId).eq('user_id', user.id).single();
  return mapFarm(data as FarmRow, (membership?.role as FarmRole | undefined) ?? 'admin');
}

export async function getDeletedFarmsForCurrentUser(): Promise<DeletedFarm[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('list_deleted_farms_for_current_user');

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as DeletedFarmRpcRow[]).map(mapDeletedFarm);
}

export async function trashFarmForCurrentUser(input: TrashFarmInput): Promise<DeletedFarm> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc('trash_farm_for_current_user', {
      target_farm_id: input.farmId,
      confirmation_name: input.confirmationName,
    })
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapDeletedFarm(data as DeletedFarmRpcRow);
}

export async function restoreFarmForCurrentUser(farmId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc('restore_farm_for_current_user', { target_farm_id: farmId })
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as { id: string; name: string };
}

export async function getFarmMembersForFarm(farmId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('list_farm_members_for_farm', {
    target_farm_id: farmId,
  });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as FarmMemberRpcRow[]).map(mapFarmMember);
}

export async function getFarmInvitationsForFarm(farmId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('farm_invitations')
    .select('id,farm_id,email,role,status,invited_by,accepted_by,created_at,accepted_at,revoked_at,expires_at')
    .eq('farm_id', farmId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as FarmInvitationRpcRow[]).map(mapFarmInvitation);
}

async function getFarmInvitationDelivery(
  supabase: SupabaseClient,
  invitationId: string,
): Promise<FarmInvitationDelivery> {
  const user = await getAuthenticatedUser(supabase);
  const [{ data: invitation, error: invitationError }, { data: profile }] = await Promise.all([
    supabase
      .from('farm_invitations')
      .select('id,farm_id,email,role,status,invited_by,accepted_by,created_at,accepted_at,revoked_at,expires_at,farms!inner(name)')
      .eq('id', invitationId)
      .single(),
    supabase
      .from('profiles')
      .select('full_name,email')
      .eq('id', user.id)
      .maybeSingle(),
  ]);

  if (invitationError) throw new Error(invitationError.message);
  return mapFarmInvitationDelivery(
    invitation as FarmInvitationDeliveryRow,
    profile?.full_name?.trim() || profile?.email || user.email || 'Gandeo',
  );
}

function latestDate(...dates: Array<string | null | undefined>) {
  const validDates = dates.filter((date): date is string => Boolean(date));

  if (validDates.length === 0) {
    return null;
  }

  return validDates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
}

async function getWorkspaceRowsForFarm(farmId: string) {
  const supabase = await createClient();
  const [animalsResult, documentsResult, transactionsResult, alertsResult] = await Promise.all([
    supabase
      .from('animals')
      .select('id,sex,status,updated_at')
      .eq('farm_id', farmId).is('deleted_at', null),
    supabase
      .from('documents')
      .select('id,status,updated_at')
      .eq('farm_id', farmId).is('deleted_at', null),
    supabase
      .from('transactions')
      .select('id,type,status,total_amount,date,updated_at')
      .eq('farm_id', farmId),
    supabase
      .from('alerts')
      .select('id,priority,resolved_at,updated_at')
      .eq('farm_id', farmId),
  ]);

  return {
    animals: animalsResult.error ? [] : ((animalsResult.data ?? []) as WorkspaceAnimalRow[]),
    documents: documentsResult.error ? [] : ((documentsResult.data ?? []) as WorkspaceDocumentRow[]),
    transactions: transactionsResult.error ? [] : ((transactionsResult.data ?? []) as WorkspaceTransactionRow[]),
    alerts: alertsResult.error ? [] : ((alertsResult.data ?? []) as WorkspaceAlertRow[]),
  };
}

export async function getFarmWorkspaceOverviews(
  farms: CurrentUserFarm[],
): Promise<FarmWorkspaceOverview[]> {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  return Promise.all(
    farms.map(async (farm) => {
      const [members, invitations, rows, productionSettings] = await Promise.all([
        getFarmMembersForFarm(farm.id).catch(() => []),
        getFarmInvitationsForFarm(farm.id).catch(() => []),
        getWorkspaceRowsForFarm(farm.id).catch(() => ({
          animals: [],
          documents: [],
          transactions: [],
          alerts: [],
        })),
        getFarmProductionSettings(farm.id, farm.farmType),
      ]);

      const activeAnimals = rows.animals.filter((animal) => animal.status === 'active');
      const pendingInvitations = invitations.filter((invitation) => invitation.status === 'pending');
      const confirmedTransactions = rows.transactions.filter(
        (transaction) => transaction.status === 'confirmed',
      );
      const monthTransactions = confirmedTransactions.filter((transaction) => {
        const date = transaction.date
          ? new Date(`${transaction.date}T00:00:00`)
          : new Date(transaction.updated_at);

        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
      });
      const incomeMonth = monthTransactions
        .filter((transaction) => transaction.type === 'income')
        .reduce((sum, transaction) => sum + Number(transaction.total_amount ?? 0), 0);
      const expensesMonth = monthTransactions
        .filter((transaction) => transaction.type === 'expense')
        .reduce((sum, transaction) => sum + Number(transaction.total_amount ?? 0), 0);
      const unresolvedAlerts = rows.alerts.filter((alert) => !alert.resolved_at);

      return {
        farm,
        productionSettings,
        members,
        pendingInvitations,
        stats: {
          animalsTotal: rows.animals.length,
          animalsActive: activeAnimals.length,
          femalesActive: activeAnimals.filter((animal) => animal.sex === 'female').length,
          malesActive: activeAnimals.filter((animal) => animal.sex === 'male').length,
          documentsTotal: rows.documents.length,
          documentsPendingReview: rows.documents.filter(
            (document) => document.status === 'received' || document.status === 'pending_review',
          ).length,
          documentsConfirmed: rows.documents.filter((document) => document.status === 'confirmed').length,
          transactionsTotal: rows.transactions.length,
          transactionsConfirmed: confirmedTransactions.length,
          incomeMonth,
          expensesMonth,
          balanceMonth: incomeMonth - expensesMonth,
          unresolvedAlerts: unresolvedAlerts.length,
          urgentAlerts: unresolvedAlerts.filter((alert) => alert.priority === 'urgent').length,
        },
        lastActivityAt: latestDate(
          farm.updatedAt,
          ...rows.animals.map((animal) => animal.updated_at),
          ...rows.documents.map((document) => document.updated_at),
          ...rows.transactions.map((transaction) => transaction.updated_at),
          ...rows.alerts.map((alert) => alert.updated_at),
        ),
      };
    }),
  );
}

export async function inviteFarmMember(input: InviteFarmMemberInput) {
  const normalized = validateInviteFarmMemberInput(input);
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc('invite_farm_member', {
      target_farm_id: normalized.farmId,
      member_email: normalized.email,
      member_role: normalized.role,
    })
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const result = data as {
    status: 'member_added' | 'invitation_pending';
    member_id: string | null;
    invitation_id: string | null;
  };

  if (!result.invitation_id) throw new Error('farm_invitation_not_found');
  const invitation = await getFarmInvitationDelivery(supabase, result.invitation_id);
  await recordAuditEvent({
    farmId: invitation.farmId,
    action: 'farm.invitation_created',
    entityType: 'farm_invitation',
    entityId: invitation.id,
    metadata: { role: invitation.role },
  });
  return { ...result, invitation };
}

export async function cancelFarmInvitation(invitationId: string) {
  const supabase = await createClient();
  const invitation = await getFarmInvitationDelivery(supabase, invitationId);
  const { error } = await supabase.rpc('cancel_farm_invitation', {
    target_invitation_id: invitationId,
  });
  if (error) throw new Error(error.message);
  await recordAuditEvent({
    farmId: invitation.farmId,
    action: 'farm.invitation_cancelled',
    entityType: 'farm_invitation',
    entityId: invitationId,
  });
}

export async function resendFarmInvitation(invitationId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc('resend_farm_invitation', {
    target_invitation_id: invitationId,
  });
  if (error) throw new Error(error.message);
  const invitation = await getFarmInvitationDelivery(supabase, invitationId);
  await recordAuditEvent({
    farmId: invitation.farmId,
    action: 'farm.invitation_resent',
    entityType: 'farm_invitation',
    entityId: invitationId,
  });
  return invitation;
}

export async function recordFarmInvitationEmailResult(
  invitation: FarmInvitationDelivery,
  sent: boolean,
  providerMessageId: string | null,
) {
  await recordAuditEvent({
    farmId: invitation.farmId,
    action: sent ? 'farm.invitation_email_sent' : 'farm.invitation_email_failed',
    entityType: 'farm_invitation',
    entityId: invitation.id,
    metadata: providerMessageId ? { providerMessageId } : {},
  });
}

export async function updateFarmMemberRole(input: {
  memberId: string;
  role: FarmInvitationRole;
}) {
  const supabase = await createClient();
  const { error } = await supabase.rpc('update_farm_member_role', {
    target_member_id: input.memberId,
    member_role: input.role,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function removeFarmMember(memberId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc('remove_farm_member', {
    target_member_id: memberId,
  });

  if (error) {
    throw new Error(error.message);
  }
}
