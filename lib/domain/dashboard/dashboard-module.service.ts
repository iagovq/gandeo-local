import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth/current-user';
import {
  normalizeDashboardModulePreference,
  validateDashboardModulePreferenceInput,
} from './dashboard-module.rules';
import type {
  DashboardModulePreference,
  DashboardModulePreferenceInput,
  DashboardModulePreferenceRow,
} from './dashboard-module.types';

async function getAuthorizedContext(farmId: string) {
  const normalizedFarmId = farmId.trim();

  if (!normalizedFarmId) {
    throw new Error('farm_not_found');
  }

  const supabase = await createClient();
  const user = await getCurrentUser();
  const { data, error } = await supabase
    .from('farm_members')
    .select('role')
    .eq('farm_id', normalizedFarmId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error('farm_permission_denied');
  }

  return { supabase, user, farmId: normalizedFarmId };
}

export async function getDashboardModulePreferences(
  farmId: string,
): Promise<DashboardModulePreference> {
  const { supabase, user, farmId: normalizedFarmId } = await getAuthorizedContext(farmId);
  const { data, error } = await supabase
    .from('dashboard_module_preferences')
    .select('module_order,hidden_modules,schema_version')
    .eq('user_id', user.id)
    .eq('farm_id', normalizedFarmId)
    .maybeSingle();

  if (error) {
    console.error('Error fetching dashboard module preferences', error);
    return normalizeDashboardModulePreference(null);
  }

  return normalizeDashboardModulePreference(data as DashboardModulePreferenceRow | null);
}

export async function saveDashboardModulePreferences(
  farmId: string,
  input: DashboardModulePreferenceInput,
): Promise<DashboardModulePreference> {
  const preferences = validateDashboardModulePreferenceInput(input);
  const { supabase, user, farmId: normalizedFarmId } = await getAuthorizedContext(farmId);
  const { data, error } = await supabase
    .from('dashboard_module_preferences')
    .upsert(
      {
        user_id: user.id,
        farm_id: normalizedFarmId,
        module_order: preferences.moduleOrder,
        hidden_modules: preferences.hiddenModules,
        schema_version: preferences.schemaVersion,
      },
      { onConflict: 'user_id,farm_id' },
    )
    .select('module_order,hidden_modules,schema_version')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return normalizeDashboardModulePreference(data as DashboardModulePreferenceRow);
}

export async function resetDashboardModulePreferences(farmId: string): Promise<void> {
  const { supabase, user, farmId: normalizedFarmId } = await getAuthorizedContext(farmId);
  const { error } = await supabase
    .from('dashboard_module_preferences')
    .delete()
    .eq('user_id', user.id)
    .eq('farm_id', normalizedFarmId);

  if (error) {
    throw new Error(error.message);
  }
}
