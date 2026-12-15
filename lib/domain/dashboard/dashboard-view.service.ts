import 'server-only';

import { getCurrentUser } from '@/lib/auth/current-user';
import { createClient } from '@/lib/supabase/server';
import {
  isDashboardViewId,
  normalizeDashboardViewPreference,
  validateDashboardViewPreferenceInput,
} from './dashboard-view.rules';
import type {
  DashboardViewId,
  DashboardViewModuleId,
  DashboardViewPreference,
  DashboardViewPreferenceInput,
  DashboardViewPreferenceRow,
} from './dashboard-view.types';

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
    throw new Error('farm_access_lookup_failed');
  }

  if (!data) {
    throw new Error('farm_permission_denied');
  }

  return { supabase, user, farmId: normalizedFarmId };
}

function assertViewId(viewId: string): asserts viewId is DashboardViewId {
  if (!isDashboardViewId(viewId)) {
    throw new Error('dashboard_view_preferences_unknown_view');
  }
}

export async function getDashboardViewPreference(
  farmId: string,
  viewId: DashboardViewId,
  availableModuleIds: readonly DashboardViewModuleId[],
): Promise<DashboardViewPreference> {
  assertViewId(viewId);
  const { supabase, user, farmId: normalizedFarmId } = await getAuthorizedContext(farmId);
  const { data, error } = await supabase
    .from('dashboard_view_preferences')
    .select('view_id,module_order,hidden_modules,layout_items,schema_version')
    .eq('user_id', user.id)
    .eq('farm_id', normalizedFarmId)
    .eq('view_id', viewId)
    .maybeSingle();

  if (error) {
    console.error('Error fetching dashboard view preference', error);
    return normalizeDashboardViewPreference(null, viewId, availableModuleIds);
  }

  return normalizeDashboardViewPreference(
    data as DashboardViewPreferenceRow | null,
    viewId,
    availableModuleIds,
  );
}

export async function saveDashboardViewPreference(
  farmId: string,
  input: DashboardViewPreferenceInput,
  availableModuleIds: readonly DashboardViewModuleId[],
): Promise<DashboardViewPreference> {
  const preferences = validateDashboardViewPreferenceInput(input, availableModuleIds);
  const { supabase, user, farmId: normalizedFarmId } = await getAuthorizedContext(farmId);
  const { data, error } = await supabase
    .from('dashboard_view_preferences')
    .upsert(
      {
        user_id: user.id,
        farm_id: normalizedFarmId,
        view_id: preferences.viewId,
        module_order: preferences.moduleOrder,
        hidden_modules: preferences.hiddenModules,
        layout_items: preferences.layoutItems,
        schema_version: preferences.schemaVersion,
      },
      { onConflict: 'user_id,farm_id,view_id' },
    )
    .select('view_id,module_order,hidden_modules,layout_items,schema_version')
    .single();

  if (error) {
    throw new Error('dashboard_view_preferences_save_failed');
  }

  return normalizeDashboardViewPreference(
    data as DashboardViewPreferenceRow,
    preferences.viewId,
    availableModuleIds,
  );
}

export async function resetDashboardViewPreference(
  farmId: string,
  viewId: DashboardViewId,
): Promise<void> {
  assertViewId(viewId);
  const { supabase, user, farmId: normalizedFarmId } = await getAuthorizedContext(farmId);
  const { error } = await supabase
    .from('dashboard_view_preferences')
    .delete()
    .eq('user_id', user.id)
    .eq('farm_id', normalizedFarmId)
    .eq('view_id', viewId);

  if (error) {
    throw new Error('dashboard_view_preferences_reset_failed');
  }
}
