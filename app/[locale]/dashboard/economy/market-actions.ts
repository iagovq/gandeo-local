'use server';

import { revalidatePath } from 'next/cache';

import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import { confirmAnimalMarketProfile, saveFarmMarketSettings, saveFeedMarketMapping } from '@/lib/domain/market-valuation/market-valuation.mutations';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';

function textValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

function revalidateEconomy(locale: Locale) {
  revalidatePath(localizePath(locale, '/dashboard/economy'));
}

export async function updateMarketSettingsAction(formData: FormData) {
  const farmId = textValue(formData, 'farmId');
  await assertCurrentUserCanEditFarmData(farmId);
  await saveFarmMarketSettings({ farmId, defaultYieldPercent: textValue(formData, 'defaultYieldPercent'), rubiaGallegaYieldPercent: textValue(formData, 'rubiaGallegaYieldPercent'), defaultClassification: textValue(formData, 'defaultClassification') as 'R' | 'U' });
  const locale = textValue(formData, 'locale');
  revalidateEconomy(isLocale(locale) ? locale : 'es');
}

export async function confirmAnimalMarketProfileAction(formData: FormData) {
  const farmId = textValue(formData, 'farmId');
  await assertCurrentUserCanEditFarmData(farmId);
  const stage = textValue(formData, 'stage') as 'rearing_lactating' | 'rearing_weaned' | 'carcass' | 'unclassified';
  const classification = textValue(formData, 'classification');
  const yieldPercent = textValue(formData, 'yieldPercent');
  await confirmAnimalMarketProfile({ farmId, animalId: textValue(formData, 'animalId'), stage, classification: stage === 'carcass' ? classification as 'R' | 'U' : null, yieldPercent: stage === 'carcass' && yieldPercent ? Number(yieldPercent) : null });
  const locale = textValue(formData, 'locale');
  revalidateEconomy(isLocale(locale) ? locale : 'es');
}

export async function updateFeedMarketMappingAction(formData: FormData) {
  const farmId = textValue(formData, 'farmId');
  await assertCurrentUserCanEditFarmData(farmId);
  await saveFeedMarketMapping({ farmId, feedProductId: textValue(formData, 'feedProductId'), marketProductKey: textValue(formData, 'marketProductKey') || null });
  const locale = textValue(formData, 'locale');
  revalidateEconomy(isLocale(locale) ? locale : 'es');
}
