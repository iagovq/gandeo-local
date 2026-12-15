import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { createClient } from '@/lib/supabase/server';

const DEFAULT_TARGET_DAYS = 35;
const MIN_TARGET_DAYS = 16;
const MAX_TARGET_DAYS = 120;

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type PastureRestSettings = {
  farmId: string;
  targetDays: number;
};

function normalizeTargetDays(value: number) {
  if (!Number.isInteger(value) || value < MIN_TARGET_DAYS || value > MAX_TARGET_DAYS) {
    throw new Error('pasture_rest_target_invalid');
  }
  return value;
}

async function getAuthenticatedUser(supabase: SupabaseClient) {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw new Error(error.message);
  if (!data.user) throw new Error('Authentication required');
  return data.user;
}

export async function getPastureRestSettingsForFarm(farmId: string, customClient?: SupabaseClient): Promise<PastureRestSettings> {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('pasture_rest_settings')
    .select('farm_id,target_days')
    .eq('farm_id', farmId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return {
    farmId,
    targetDays: data?.target_days == null ? DEFAULT_TARGET_DAYS : normalizeTargetDays(Number(data.target_days)),
  };
}

export async function savePastureRestSettingsForFarm(input: { farmId: string; targetDays: number }) {
  const targetDays = normalizeTargetDays(input.targetDays);
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data: existing, error: existingError } = await supabase
    .from('pasture_rest_settings')
    .select('farm_id')
    .eq('farm_id', input.farmId)
    .maybeSingle();

  if (existingError) throw new Error(existingError.message);

  const result = existing
    ? await supabase
      .from('pasture_rest_settings')
      .update({ target_days: targetDays, updated_by: user.id })
      .eq('farm_id', input.farmId)
      .select('farm_id,target_days')
      .single()
    : await supabase
      .from('pasture_rest_settings')
      .insert({ farm_id: input.farmId, target_days: targetDays, created_by: user.id, updated_by: user.id })
      .select('farm_id,target_days')
      .single();

  if (result.error || !result.data) throw new Error(result.error?.message ?? 'pasture_rest_settings_save_failed');

  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: user.id,
    action: 'pasture_rest_settings.updated',
    entityType: 'pasture_rest_settings',
    entityId: input.farmId,
    metadata: { targetDays },
  });

  return { farmId: input.farmId, targetDays: Number(result.data.target_days) } satisfies PastureRestSettings;
}
