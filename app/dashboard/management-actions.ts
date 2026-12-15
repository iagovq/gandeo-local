'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import { moveAnimalsToLot } from '@/lib/domain/animals/animal.service';
import { assignLotToPasture } from '@/lib/domain/pastures/pasture.service';
import {
  createLotSireExposure,
  createQuickFeedTemplateForFarm,
  recordManagementAlertForFarm,
  updateManagementAlertPreferences,
} from '@/lib/domain/management/management.service';
import { getLocaleFromPathname, localizePath } from '@/lib/i18n/navigation';

function formText(formData: FormData, key: string) {
  const value = String(formData.get(key) ?? '').trim();
  return value || undefined;
}

function formBoolean(formData: FormData, key: string) {
  return formData.get(key) === 'on' || formData.get(key) === 'true';
}

function managementErrorCode(error: unknown) {
  if (!(error instanceof Error)) return 'saveError';
  return ({
    lot_family_conflict: 'lotFamilyConflict',
    lot_move_date_before_membership: 'lotDateBeforeMembership',
    lot_move_date_invalid: 'lotDateInvalid',
    animal_not_active: 'animalNotActive',
    management_date_order_invalid: 'dateOrderInvalid',
    management_sire_required: 'sireRequired',
    management_sire_invalid: 'sireInvalid',
    management_certainty_invalid: 'certaintyInvalid',
  } as Record<string, string>)[error.message] ?? 'saveError';
}

async function returnToManagement(farmId: string, status: 'ok' | 'error', error?: unknown) {
  const referer = (await headers()).get('referer') ?? '/es/dashboard/animals';
  const locale = getLocaleFromPathname(new URL(referer, 'http://localhost').pathname);
  const params = new URLSearchParams({ farm: farmId, management: status });
  if (status === 'error') params.set('managementError', managementErrorCode(error));
  revalidatePath(localizePath(locale, '/dashboard/animals'));
  redirect(`${localizePath(locale, '/dashboard/animals')}?${params.toString()}`);
}

export async function moveManagementAnimalsAction(formData: FormData) {
  const farmId = formText(formData, 'farmId');
  const lotId = formText(formData, 'lotId');
  const animalIds = String(formData.get('animalIds') ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  if (!farmId || !lotId || animalIds.length === 0) return;
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await moveAnimalsToLot({ farmId, lotId, animalIds, joinedAt: formText(formData, 'effectiveDate') });
    await recordManagementAlertForFarm({
      farmId,
      kind: 'lotChanges',
      referenceId: `lot-change:${lotId}:${formText(formData, 'effectiveDate') ?? 'today'}:${animalIds.join('-')}`,
      title: 'Cambio de lote registrado',
      description: `${animalIds.length} animal(es) cambiaron al grupo seleccionado.`,
      priority: 'low',
    });
    await returnToManagement(farmId, 'ok');
  } catch (error) {
    await returnToManagement(farmId, 'error', error);
  }
}

export async function assignManagementPastureAction(formData: FormData) {
  const farmId = formText(formData, 'farmId');
  const lotId = formText(formData, 'lotId');
  const pastureId = formText(formData, 'pastureId');
  const startDate = formText(formData, 'startDate');
  if (!farmId || !lotId || !pastureId || !startDate) return;
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await assignLotToPasture({ farmId, lotId, pastureId, startDate });
    await returnToManagement(farmId, 'ok');
  } catch (error) {
    await returnToManagement(farmId, 'error', error);
  }
}

export async function createManagementFeedTemplateAction(formData: FormData) {
  const farmId = formText(formData, 'farmId');
  const lotId = formText(formData, 'lotId');
  const template = formText(formData, 'template') as Parameters<typeof createQuickFeedTemplateForFarm>[0]['template'] | undefined;
  const startDate = formText(formData, 'startDate');
  if (!farmId || !lotId || !template || !startDate) return;
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await createQuickFeedTemplateForFarm({ farmId, lotId, template, startDate });
    await returnToManagement(farmId, 'ok');
  } catch (error) {
    await returnToManagement(farmId, 'error', error);
  }
}

export async function createManagementSireExposureAction(formData: FormData) {
  const farmId = formText(formData, 'farmId');
  const lotId = formText(formData, 'lotId');
  const sireId = formText(formData, 'sireId');
  const sireName = formText(formData, 'sireName');
  const startDate = formText(formData, 'startDate');
  if (!farmId || !lotId || !startDate) return;
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await createLotSireExposure({
      farmId,
      lotId,
      sireId,
      sireName,
      startDate,
      endDate: formText(formData, 'endDate'),
      certainty: (formText(formData, 'certainty') as 'observed' | 'possible' | 'unknown' | undefined) ?? 'observed',
      notes: formText(formData, 'notes'),
    });
    await returnToManagement(farmId, 'ok');
  } catch (error) {
    await returnToManagement(farmId, 'error', error);
  }
}

export async function updateManagementAlertsAction(formData: FormData) {
  const farmId = formText(formData, 'farmId');
  if (!farmId) return;
  try {
    await assertCurrentUserCanEditFarmData(farmId);
    await updateManagementAlertPreferences({
      farmId,
      enabled: formBoolean(formData, 'enabled'),
      lotChanges: formBoolean(formData, 'lotChanges'),
      incompleteData: formBoolean(formData, 'incompleteData'),
      annualReview: formBoolean(formData, 'annualReview'),
    });
    await returnToManagement(farmId, 'ok');
  } catch (error) {
    await returnToManagement(farmId, 'error', error);
  }
}
