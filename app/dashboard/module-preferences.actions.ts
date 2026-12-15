'use server';

import { revalidatePath } from 'next/cache';

import { getLocale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import {
  getDashboardModulePreferences,
  resetDashboardModulePreferences,
  saveDashboardModulePreferences,
} from '@/lib/domain/dashboard/dashboard-module.service';
import type { DashboardModulePreference } from '@/lib/domain/dashboard/dashboard-module.types';

type DashboardModulePreferenceActionInput = {
  locale: string;
  farmId: string;
};

type SaveDashboardModulePreferenceActionInput = DashboardModulePreferenceActionInput & {
  moduleOrder: string[];
  hiddenModules: string[];
};

type SaveDashboardModulePreferenceActionResult =
  | { ok: true; preferences: DashboardModulePreference }
  | {
      ok: false;
      error: 'unauthenticated' | 'farm_not_found' | 'invalid_preferences' | 'save_failed';
    };

type ResetDashboardModulePreferenceActionResult =
  | { ok: true; preferences: DashboardModulePreference }
  | {
      ok: false;
      error: 'unauthenticated' | 'farm_not_found' | 'reset_failed';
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
  if (error.message.startsWith('dashboard_module_preferences_')) {
    return 'invalid_preferences';
  }

  return fallback;
}

function revalidateDashboardModulePreferencePaths(locale: ReturnType<typeof getLocale>, farmId: string) {
  const farmQuery = '?farm=' + encodeURIComponent(farmId);
  revalidatePath(localizePath(locale, '/dashboard') + farmQuery);
  revalidatePath(localizePath(locale, '/dashboard/settings/preferences') + farmQuery);
}

export async function saveDashboardModulePreferencesAction(
  input: SaveDashboardModulePreferenceActionInput,
): Promise<SaveDashboardModulePreferenceActionResult> {
  const locale = getLocale(input?.locale);

  try {
    const preferences = await saveDashboardModulePreferences(input.farmId, {
      moduleOrder: input.moduleOrder,
      hiddenModules: input.hiddenModules,
    });
    revalidateDashboardModulePreferencePaths(locale, input.farmId);
    return { ok: true, preferences };
  } catch (error) {
    const errorCode = getActionErrorCode(error, 'save_failed');
    return {
      ok: false,
      error: errorCode === 'reset_failed' ? 'save_failed' : errorCode,
    };
  }
}

export async function resetDashboardModulePreferencesAction(
  input: DashboardModulePreferenceActionInput,
): Promise<ResetDashboardModulePreferenceActionResult> {
  const locale = getLocale(input?.locale);

  try {
    await resetDashboardModulePreferences(input.farmId);
    const preferences = await getDashboardModulePreferences(input.farmId);
    revalidateDashboardModulePreferencePaths(locale, input.farmId);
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
