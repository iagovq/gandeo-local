'use server';

import { revalidatePath } from 'next/cache';

import {
  archiveDairyTank,
  createDairyLactation,
  createDairyTank,
  createManualMilkExclusion,
  createMilkProductionRecord,
  createMilkSample,
  completeMilkExclusion,
  getDairyAnimalSnapshot,
  transitionDairyLactation,
  transitionDairyRecord,
} from '@/lib/domain/dairy-core/dairy-core.service';
import {
  createMilkContract,
  createMilkDelivery,
  createMilkSettlement,
  createSettlementTransactionDraft,
  transitionMilkContract,
  transitionMilkDelivery,
} from '@/lib/domain/dairy-core/dairy-commercial.service';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { createDairyForecastSnapshot, createUdderHealthEvent } from '@/lib/domain/dairy-analytics/dairy-analytics.service';

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? '').trim();
}

function requiredNumber(formData: FormData, key: string) {
  const raw = value(formData, key).replace(',', '.');
  const parsed = Number(raw);
  if (!raw || !Number.isFinite(parsed)) throw new Error(`${key}_invalid`);
  return parsed;
}

function optionalNumber(formData: FormData, key: string) {
  const raw = value(formData, key).replace(',', '.');
  if (!raw) return undefined;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) throw new Error(`${key}_invalid`);
  return parsed;
}

function localeFrom(formData: FormData): Locale {
  const requested = value(formData, 'locale');
  return isLocale(requested) ? requested : defaultLocale;
}

function revalidateDairy(locale: Locale) {
  revalidatePath(localizePath(locale, '/dashboard'));
  revalidatePath(localizePath(locale, '/dashboard/animals'));
  revalidatePath(localizePath(locale, '/dashboard/economy'));
}

export async function createDairyTankAction(formData: FormData) {
  const locale = localeFrom(formData);
  await createDairyTank(value(formData, 'farmId'), {
    name: value(formData, 'name'),
    identifier: value(formData, 'identifier'),
    capacityLiters: requiredNumber(formData, 'capacityLiters'),
    targetTemperatureC: optionalNumber(formData, 'targetTemperatureC'),
  });
  revalidateDairy(locale);
}

export async function archiveDairyTankAction(formData: FormData) {
  const locale = localeFrom(formData);
  await archiveDairyTank(value(formData, 'farmId'), value(formData, 'tankId'));
  revalidateDairy(locale);
}

export async function createDairyLactationAction(formData: FormData) {
  const locale = localeFrom(formData);
  await createDairyLactation(value(formData, 'farmId'), {
    animalId: value(formData, 'animalId'),
    lactationNumber: requiredNumber(formData, 'lactationNumber'),
    startDate: value(formData, 'startDate'),
    notes: value(formData, 'notes'),
  });
  revalidateDairy(locale);
}

export async function createMilkProductionAction(formData: FormData) {
  const locale = localeFrom(formData);
  await createMilkProductionRecord(value(formData, 'farmId'), {
    scope: value(formData, 'scope'),
    liters: requiredNumber(formData, 'liters'),
    recordDate: value(formData, 'recordDate'),
    shift: value(formData, 'shift'),
    tankId: value(formData, 'tankId') || undefined,
    animalId: value(formData, 'animalId') || undefined,
    lactationId: value(formData, 'lactationId') || undefined,
    confirm: formData.get('confirm') === 'on',
  });
  revalidateDairy(locale);
}

export async function createMilkSampleAction(formData: FormData) {
  const locale = localeFrom(formData);
  await createMilkSample(value(formData, 'farmId'), {
    context: value(formData, 'context'),
    sampledAt: value(formData, 'sampledAt'),
    sampleCode: value(formData, 'sampleCode'),
    laboratory: value(formData, 'laboratory'),
    tankId: value(formData, 'tankId') || undefined,
    animalId: value(formData, 'animalId') || undefined,
    deliveryId: value(formData, 'deliveryId') || undefined,
    fatPercent: optionalNumber(formData, 'fatPercent'),
    proteinPercent: optionalNumber(formData, 'proteinPercent'),
    lactosePercent: optionalNumber(formData, 'lactosePercent'),
    solidsNonFatPercent: optionalNumber(formData, 'solidsNonFatPercent'),
    caseinPercent: optionalNumber(formData, 'caseinPercent'),
    ureaMgDl: optionalNumber(formData, 'ureaMgDl'),
    ph: optionalNumber(formData, 'ph'),
    bhbMmolL: optionalNumber(formData, 'bhbMmolL'),
    somaticCellsPerMl: optionalNumber(formData, 'somaticCellsPerMl'),
    bacteriaCfuPerMl: optionalNumber(formData, 'bacteriaCfuPerMl'),
    freezingPointC: optionalNumber(formData, 'freezingPointC'),
    inhibitorsStatus: value(formData, 'inhibitorsStatus') || 'not_tested',
    confirm: formData.get('confirm') === 'on',
  });
  revalidateDairy(locale);
}

export async function createManualMilkExclusionAction(formData: FormData) {
  const locale = localeFrom(formData);
  await createManualMilkExclusion(value(formData, 'farmId'), {
    animalId: value(formData, 'animalId'),
    startsAt: value(formData, 'startsAt'),
    expectedEndsAt: value(formData, 'expectedEndsAt') || undefined,
    reason: value(formData, 'reason'),
    destination: value(formData, 'destination') as 'discarded' | 'separated' | 'other',
  });
  revalidateDairy(locale);
}

export async function transitionDairyLactationAction(formData: FormData) {
  const locale = localeFrom(formData);
  await transitionDairyLactation(value(formData, 'farmId'), {
    lactationId: value(formData, 'lactationId'),
    status: value(formData, 'targetStatus') as 'dry' | 'closed' | 'cancelled',
    date: value(formData, 'transitionDate'),
    reason: value(formData, 'reason'),
  });
  revalidateDairy(locale);
}

export async function completeMilkExclusionAction(formData: FormData) {
  const locale = localeFrom(formData);
  await completeMilkExclusion(value(formData, 'farmId'), {
    exclusionId: value(formData, 'exclusionId'),
    actualEndsAt: value(formData, 'actualEndsAt'),
  });
  revalidateDairy(locale);
}

export async function transitionDairyRecordAction(formData: FormData) {
  const locale = localeFrom(formData);
  await transitionDairyRecord(value(formData, 'farmId'), {
    recordType: value(formData, 'recordType') as 'production' | 'sample',
    recordId: value(formData, 'recordId'),
    status: value(formData, 'targetStatus') as 'confirmed' | 'cancelled',
    reason: value(formData, 'reason'),
  });
  revalidateDairy(locale);
}

export async function createMilkDeliveryAction(formData: FormData) {
  const locale = localeFrom(formData);
  await createMilkDelivery(value(formData, 'farmId'), {
    collectedAt: value(formData, 'collectedAt'),
    liters: requiredNumber(formData, 'liters'),
    tankIds: formData.getAll('tankIds').map((item) => String(item)).filter(Boolean),
    buyerContactId: value(formData, 'buyerContactId') || undefined,
    receiptNumber: value(formData, 'receiptNumber'),
    temperatureC: optionalNumber(formData, 'temperatureC'),
    operatorName: value(formData, 'operatorName'),
    tankerIdentifier: value(formData, 'tankerIdentifier'),
    visualInspection: value(formData, 'visualInspection'),
    cleaningRecord: value(formData, 'cleaningRecord'),
    sampleTaken: formData.get('sampleTaken') === 'on',
    samplerReference: value(formData, 'samplerReference'),
    inhibitorsStatus: value(formData, 'inhibitorsStatus') || 'not_tested',
  });
  revalidateDairy(locale);
}

export async function transitionMilkDeliveryAction(formData: FormData) {
  const locale = localeFrom(formData);
  await transitionMilkDelivery(value(formData, 'farmId'), {
    deliveryId: value(formData, 'deliveryId'),
    status: value(formData, 'targetStatus') as 'collected' | 'rejected' | 'cancelled',
    reason: value(formData, 'reason'),
  });
  revalidateDairy(locale);
}

export async function createMilkSettlementAction(formData: FormData) {
  const locale = localeFrom(formData);
  const baseAmount = requiredNumber(formData, 'baseAmount');
  const taxAmount = optionalNumber(formData, 'taxAmount') ?? 0;
  const totalAmount = requiredNumber(formData, 'totalAmount');
  const adjustment = Math.round((totalAmount - baseAmount - taxAmount) * 100) / 100;
  await createMilkSettlement(value(formData, 'farmId'), {
    buyerContactId: value(formData, 'buyerContactId') || undefined,
    periodStart: value(formData, 'periodStart'),
    periodEnd: value(formData, 'periodEnd'),
    settledLiters: requiredNumber(formData, 'settledLiters'),
    baseAmount,
    taxAmount,
    withholdingAmount: optionalNumber(formData, 'withholdingAmount') ?? 0,
    totalAmount,
    lines: [
      { type: 'base', description: 'Importe base', amount: baseAmount },
      ...(taxAmount !== 0 ? [{ type: 'tax' as const, description: 'Impuestos', amount: taxAmount }] : []),
      ...(adjustment !== 0 ? [{ type: 'other' as const, description: 'Primas, penalizaciones y ajustes', amount: adjustment }] : []),
    ],
  });
  revalidateDairy(locale);
}

export async function createMilkContractAction(formData: FormData) {
  const locale = localeFrom(formData);
  await createMilkContract(value(formData, 'farmId'), {
    buyerContactId: value(formData, 'buyerContactId') || undefined,
    validFrom: value(formData, 'validFrom'),
    validTo: value(formData, 'validTo') || undefined,
    priceType: value(formData, 'priceType') as 'fixed' | 'variable' | 'mixed',
    contractedLiters: optionalNumber(formData, 'contractedLiters'),
    priceFormula: value(formData, 'priceFormula'),
  });
  revalidateDairy(locale);
}

export async function transitionMilkContractAction(formData: FormData) {
  const locale = localeFrom(formData);
  await transitionMilkContract(value(formData, 'farmId'), {
    contractId: value(formData, 'contractId'),
    status: value(formData, 'targetStatus') as 'terminated' | 'cancelled',
    reason: value(formData, 'reason'),
  });
  revalidateDairy(locale);
}

export async function createSettlementTransactionDraftAction(formData: FormData) {
  const locale = localeFrom(formData);
  await createSettlementTransactionDraft(value(formData, 'farmId'), value(formData, 'settlementId'));
  revalidateDairy(locale);
}

export async function getDairyAnimalSnapshotAction(input: { farmId: string; animalId: string }) {
  return getDairyAnimalSnapshot(input.farmId, input.animalId);
}

export async function createUdderHealthEventAction(formData: FormData) {
  const locale = localeFrom(formData);
  await createUdderHealthEvent(value(formData, 'farmId'), {
    animalId: value(formData, 'animalId'),
    occurredAt: value(formData, 'occurredAt'),
    eventKind: value(formData, 'eventKind') as 'clinical_mastitis' | 'subclinical_indicator' | 'injury' | 'edema' | 'other',
    quarter: (value(formData, 'quarter') || null) as 'front_left' | 'front_right' | 'rear_left' | 'rear_right' | 'multiple' | 'unknown' | null,
    severity: value(formData, 'severity') as 'mild' | 'moderate' | 'severe' | 'unknown',
    observations: value(formData, 'observations'),
  });
  revalidateDairy(locale);
}

export async function createDairyForecastAction(formData: FormData) {
  const locale = localeFrom(formData);
  await createDairyForecastSnapshot(value(formData, 'farmId'), {
    fiscalYear: requiredNumber(formData, 'fiscalYear'),
    scenario: value(formData, 'scenario') as 'conservative' | 'base' | 'favorable',
    openingCashCents: Math.round(requiredNumber(formData, 'openingCash') * 100),
    assumptions: {
      monthlyLiters: requiredNumber(formData, 'monthlyLiters'),
      priceCentsPerLiter: requiredNumber(formData, 'priceCentsPerLiter'),
      feedCostCentsPerLiter: requiredNumber(formData, 'feedCostCentsPerLiter'),
      otherVariableCostCentsPerLiter: requiredNumber(formData, 'otherVariableCostCentsPerLiter'),
      monthlyFixedCostsCents: Math.round(requiredNumber(formData, 'monthlyFixedCosts') * 100),
      monthlyProductionChangeRate: requiredNumber(formData, 'monthlyProductionChangePercent') / 100,
      milkPriceChangeRate: requiredNumber(formData, 'milkPriceChangePercent') / 100,
    },
  }, formData.get('confirm') === 'on');
  revalidateDairy(locale);
}
