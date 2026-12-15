'use server';

import { revalidatePath } from 'next/cache';

import { getCurrentUserEntitlements } from '@/lib/billing/entitlements';
import { getLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import {
  getDashboardViewModuleIds,
  isDashboardViewId,
} from '@/lib/domain/dashboard/dashboard-view.rules';
import {
  getDashboardViewPreference,
  resetDashboardViewPreference,
  saveDashboardViewPreference,
} from '@/lib/domain/dashboard/dashboard-view.service';
import type { DashboardViewId, DashboardViewPreference } from '@/lib/domain/dashboard/dashboard-view.types';
import { getCurrentUserFarms, getFarmProductionSettings } from '@/lib/domain/farms/farm.service';
import { getFarmProductCapabilities } from '@/lib/domain/production-profile/production-profile.rules';

type DashboardViewPreferenceActionInput = {
  locale: string;
  farmId: string;
  viewId: string;
};

type SaveDashboardViewPreferenceActionInput = DashboardViewPreferenceActionInput & {
  moduleOrder: string[];
  hiddenModules: string[];
  layoutItems?: unknown[];
};

type SaveDashboardViewPreferenceActionResult =
  | { ok: true; preferences: DashboardViewPreference }
  | {
      ok: false;
      error: 'unauthenticated' | 'farm_not_found' | 'invalid_preferences' | 'save_failed';
    };

type ResetDashboardViewPreferenceActionResult =
  | { ok: true; preferences: DashboardViewPreference }
  | {
      ok: false;
      error: 'unauthenticated' | 'farm_not_found' | 'reset_failed';
    };

const viewPaths: Record<DashboardViewId, string> = {
  overview: '/dashboard',
  animals: '/dashboard/animals',
  economy: '/dashboard/economy',
  tools: '/dashboard/tools',
};

function getActionErrorCode(
  error: unknown,
  fallback: 'save_failed' | 'reset_failed',
): 'unauthenticated' | 'farm_not_found' | 'invalid_preferences' | 'save_failed' | 'reset_failed' {
  if (!(error instanceof Error)) return fallback;

  if (error.message === 'Authentication required') return 'unauthenticated';
  if (error.message === 'farm_not_found' || error.message === 'farm_permission_denied') {
    return 'farm_not_found';
  }
  if (error.message === 'dashboard_view_preferences_save_failed') return 'save_failed';
  if (error.message === 'dashboard_view_preferences_reset_failed') return 'reset_failed';
  if (error.message.startsWith('dashboard_view_preferences_')) {
    return 'invalid_preferences';
  }

  return fallback;
}

function revalidateDashboardViewPath(locale: Locale, farmId: string, viewId: DashboardViewId) {
  const farmQuery = '?farm=' + encodeURIComponent(farmId);
  revalidatePath(localizePath(locale, viewPaths[viewId]) + farmQuery);
}

async function getAvailableModuleIds(farmId: string, viewId: DashboardViewId) {
  const [entitlements, farms] = await Promise.all([
    getCurrentUserEntitlements(),
    getCurrentUserFarms(),
  ]);
  const farm = farms.find((candidate) => candidate.id === farmId);
  if (!farm) throw new Error('farm_not_found');
  const settings = await getFarmProductionSettings(farm.id, farm.farmType);
  const capabilities = getFarmProductCapabilities({
    farmType: farm.farmType,
    settings,
    entitlements: entitlements.features,
  });
  return getDashboardViewModuleIds(viewId, entitlements.features, capabilities);
}

export async function saveDashboardViewPreferenceAction(
  input: SaveDashboardViewPreferenceActionInput,
): Promise<SaveDashboardViewPreferenceActionResult> {
  const locale = getLocale(input?.locale);

  try {
    if (!isDashboardViewId(input?.viewId)) {
      return { ok: false, error: 'invalid_preferences' };
    }

    const availableModuleIds = await getAvailableModuleIds(input.farmId, input.viewId);
    const preferences = await saveDashboardViewPreference(input.farmId, {
      viewId: input.viewId,
      moduleOrder: input.moduleOrder,
      hiddenModules: input.hiddenModules,
      layoutItems: input.layoutItems,
    }, availableModuleIds);
    revalidateDashboardViewPath(locale, input.farmId, input.viewId);
    return { ok: true, preferences };
  } catch (error) {
    const errorCode = getActionErrorCode(error, 'save_failed');
    return {
      ok: false,
      error: errorCode === 'reset_failed' ? 'save_failed' : errorCode,
    };
  }
}

export async function resetDashboardViewPreferenceAction(
  input: DashboardViewPreferenceActionInput,
): Promise<ResetDashboardViewPreferenceActionResult> {
  const locale = getLocale(input?.locale);

  try {
    if (!isDashboardViewId(input?.viewId)) {
      return { ok: false, error: 'reset_failed' };
    }

    const availableModuleIds = await getAvailableModuleIds(input.farmId, input.viewId);
    await resetDashboardViewPreference(input.farmId, input.viewId);
    const preferences = await getDashboardViewPreference(input.farmId, input.viewId, availableModuleIds);
    revalidateDashboardViewPath(locale, input.farmId, input.viewId);
    return { ok: true, preferences };
  } catch (error) {
    const errorCode = getActionErrorCode(error, 'reset_failed');
    return {
      ok: false,
      error: errorCode === 'unauthenticated' || errorCode === 'farm_not_found'
        ? errorCode
        : 'reset_failed',
    };
  }
}
