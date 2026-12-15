import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { resolveCommercialAccessByEmail } from '@/lib/billing/commercial-access';
type SupabaseClient = Awaited<ReturnType<typeof createClient>>;
import { getGestationEventsForFarm } from '@/lib/domain/reproduction/gestation-event.service';
import 'server-only';

import { getAnimalsForFarm } from '@/lib/domain/animals/animal.service';
import { getDocumentsForFarm } from '@/lib/domain/documents/document.service';
import { getTreatmentsForFarm } from '@/lib/domain/health/health.service';
import { getActiveLotMembershipsForFarm, getLotMembershipHistoryForFarm, getLotsForFarm } from '@/lib/domain/lots/lot.service';
import { getBirthsForFarm, getBreedingEventsForFarm, getPregnancyChecksForFarm } from '@/lib/domain/reproduction/reproduction.service';
import { getWeightRecordsForFarm } from '@/lib/domain/weight/weight.service';
import { getAnimalEconomicsForFarm, getTransactionsForFarm } from '@/lib/domain/transactions/transaction.service';
import { getCurrentUserFarms, selectCurrentUserFarm } from '@/lib/domain/farms/farm.service';
import type { Locale } from '@/lib/i18n/config';
import { applyOperationalReportFilters, operationalReportFieldCatalog, validateOperationalReportConfig } from './operational-report.rules';
import type { OperationalReportCell, OperationalReportConfig, OperationalReportResult, OperationalReportRow, OperationalReportSource } from './operational-report.types';

import { addGrowthMetrics } from '@/lib/domain/weight/growth-metrics';
import { deriveReproductiveStatus } from '@/lib/domain/reproduction/reproductive-status';

import { getGrazingOccupationHistoryForFarm, getOperationalUnitsForFarm } from '@/lib/domain/operations/operations.service';
import { getPasturesForFarm } from '@/lib/domain/pastures/pasture.service';
import { calculateGrazingPressure } from '@/lib/domain/operations/grazing-metrics';

const maxReportRows = 1_000;

function todayInMadrid() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function isoDateWithAddedMonths(value: string, months: number) {
  const [year, month, day] = value.split('-').map(Number);
  const firstTargetDay = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastTargetDay = new Date(Date.UTC(firstTargetDay.getUTCFullYear(), firstTargetDay.getUTCMonth() + 1, 0)).getUTCDate();
  firstTargetDay.setUTCDate(Math.min(day, lastTargetDay));
  return firstTargetDay.toISOString().slice(0, 10);
}

function dayDifference(from: string, to: string) {
  const fromValue = Date.parse(`${from}T00:00:00.000Z`);
  const toValue = Date.parse(`${to}T00:00:00.000Z`);
  if (!Number.isFinite(fromValue) || !Number.isFinite(toValue)) return null;
  return Math.round((toValue - fromValue) / 86_400_000);
}

function ageInMonths(birthDate: string | null, today: string) {
  if (!birthDate) return null;
  const [birthYear, birthMonth, birthDay] = birthDate.split('-').map(Number);
  const [todayYear, todayMonth] = today.split('-').map(Number);
  if (![birthYear, birthMonth, birthDay, todayYear, todayMonth].every(Number.isFinite)) return null;
  let months = (todayYear - birthYear) * 12 + (todayMonth - birthMonth);
  if (isoDateWithAddedMonths(birthDate, months) > today) months -= 1;
  return Math.max(0, months);
}

function eventAnimalLabel(earTag: string | null | undefined, name: string | null | undefined) {
  return [earTag, name].filter(Boolean).join(' · ') || null;
}

function asReportNumber(value: string | number | null | undefined): number | null {
  if (value == null || value === '') return null;
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function sortRows(rows: OperationalReportRow[], config: OperationalReportConfig) {
  if (!config.sortField) return rows;
  const field = operationalReportFieldCatalog[config.source].find(({ id }) => id === config.sortField);
  if (!field) return rows;
  const multiplier = config.sortDirection === 'desc' ? -1 : 1;
  return rows.toSorted((left, right) => {
    const a = left[config.sortField!];
    const b = right[config.sortField!];
    if (a == null && b == null) return 0;
    if (a == null) return 1;
    if (b == null) return -1;
    let result = 0;
    if (field.type === 'number') result = Number(a) - Number(b);
    else result = String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' });
    return result * multiplier;
  });
}

async function buildAnimalsRows(farmId: string, today: string, customClient?: SupabaseClient): Promise<OperationalReportRow[]> {
  const [animals, breedingEvents, births, treatments, weights, economics, memberships, pregnancyChecks, gestationEvents] = await Promise.all([
    getAnimalsForFarm(farmId, customClient), getBreedingEventsForFarm(farmId, customClient), getBirthsForFarm(farmId, customClient),
    getTreatmentsForFarm(farmId, customClient), getWeightRecordsForFarm(farmId, customClient), getAnimalEconomicsForFarm(farmId, customClient),
    getActiveLotMembershipsForFarm(farmId, customClient), getPregnancyChecksForFarm(farmId, customClient), getGestationEventsForFarm(farmId, customClient),
  ]);
  const birthsByMother = new Map<string, string[]>();
  for (const birth of births) {
    const dates = birthsByMother.get(birth.motherId) ?? [];
    dates.push(birth.birthDate);
    birthsByMother.set(birth.motherId, dates);
  }
  const breedingByAnimal = new Map<string, typeof breedingEvents>();
  for (const event of breedingEvents) {
    const events = breedingByAnimal.get(event.femaleId) ?? [];
    events.push(event);
    breedingByAnimal.set(event.femaleId, events);
  }
  const treatmentByAnimal = new Map<string, typeof treatments>();
  for (const treatment of treatments) {
    const records = treatmentByAnimal.get(treatment.animalId) ?? [];
    records.push(treatment);
    treatmentByAnimal.set(treatment.animalId, records);
  }
  const weightsByAnimal = new Map<string, typeof weights>();
  for (const weight of weights) {
    const records = weightsByAnimal.get(weight.animalId) ?? [];
    records.push(weight);
    weightsByAnimal.set(weight.animalId, records);
  }
  const economicsByAnimal = new Map(economics.map((value) => [value.animalId, value]));
  const lotByAnimal = new Map<string, string[]>();
  for (const membership of memberships) {
    const names = lotByAnimal.get(membership.animalId) ?? [];
    if (membership.lotName && !names.includes(membership.lotName)) names.push(membership.lotName);
    lotByAnimal.set(membership.animalId, names);
  }

  return animals.map((animal) => {
    const birthDates = birthsByMother.get(animal.id) ?? [];
    const lastCalving = birthDates.toSorted().at(-1) ?? null;
    const matings = (breedingByAnimal.get(animal.id) ?? []).toSorted((a, b) => b.eventDate.localeCompare(a.eventDate));
    const lastMating = matings[0] ?? null;
    const reproductive = deriveReproductiveStatus(lastCalving, matings, pregnancyChecks.filter((check) => check.animalId === animal.id), gestationEvents.filter((event) => event.animalId === animal.id));
    const expectedCalving = reproductive.expectedCalving;
    const motherBirths = births.filter((birth) => birth.motherId === animal.id);
    const intervals = motherBirths.map((birth) => birth.metrics?.intercalvingDays).filter((days): days is number => days != null);
    const treatmentRows = (treatmentByAnimal.get(animal.id) ?? []).toSorted((a, b) => b.treatmentDate.localeCompare(a.treatmentDate));
    const weightRows = (weightsByAnimal.get(animal.id) ?? []).toSorted((a, b) => b.weightDate.localeCompare(a.weightDate));
    const latestTreatment = treatmentRows.find((record) => record.status !== 'cancelled');
    const latestWeight = weightRows[0];
    const economicsRow = economicsByAnimal.get(animal.id);
    const ageMonths = ageInMonths(animal.birthDate, today);
    const tgsLimitDate = animal.birthDate ? isoDateWithAddedMonths(animal.birthDate, 10) : null;
    const daysToTgsLimit = tgsLimitDate ? dayDifference(today, tgsLimitDate) : null;
    const tgsAgeWindow = daysToTgsLimit == null
      ? 'missing_birth_date'
      : daysToTgsLimit <= 0 ? 'passed' : daysToTgsLimit <= 30 ? 'approaching' : 'far';
    const daysToCalving = expectedCalving ? dayDifference(today, expectedCalving) : null;
    const reviewThreshold = isoDateWithAddedMonths(today, -11);
    const needsMatingReview = animal.sex === 'female'
      && animal.status === 'active'
      && Boolean(lastCalving && lastCalving <= reviewThreshold)
      && reproductive.needsMatingReview;

    return {
      earTag: animal.earTag,
      name: animal.name,
      sex: animal.sex,
      breed: animal.breed,
      birthDate: animal.birthDate,
      ageMonths,
      status: animal.status,
      lot: (lotByAnimal.get(animal.id) ?? []).join(', ') || null,
      lastCalving,
      lastMating: lastMating?.eventDate ?? null,
      sire: lastMating ? eventAnimalLabel(lastMating.sire?.earTag, lastMating.sire?.name) ?? lastMating.sireName : null,
      matingStatus: lastMating?.status ?? null,
      expectedCalving,
      daysToCalving,
      calvingMonth: expectedCalving?.slice(0, 7) ?? null,
      needsMatingReview,
      pregnancyConfirmed: reproductive.pregnancyConfirmed,
      pregnancyResult: reproductive.pregnancyResult,
      predictionBasis: reproductive.predictionBasis,
      birthCount: motherBirths.length,
      liveCalves: motherBirths.flatMap((birth) => birth.offspring ?? []).filter((calf) => calf.outcome === 'live').length,
      stillbornCalves: motherBirths.flatMap((birth) => birth.offspring ?? []).filter((calf) => calf.outcome === 'stillborn').length,
      difficultBirths: motherBirths.filter((birth) => birth.deliveryDifficulty === 'difficult').length,
      meanIntercalvingDays: intervals.length ? intervals.reduce((total, days) => total + days, 0) / intervals.length : null,
      lastTreatment: latestTreatment?.treatmentDate ?? null,
      treatmentCount: treatmentRows.length,
      lastWeight: latestWeight?.weightKg ?? null,
      lastWeightDate: latestWeight?.weightDate ?? null,
      income: economicsRow?.income ?? 0,
      expenses: economicsRow?.expenses ?? 0,
      margin: economicsRow?.margin ?? 0,
      transactionCount: economicsRow?.transactionsCount ?? 0,
      tgsLimitDate,
      daysToTgsLimit,
      tgsAgeWindow,
    } satisfies OperationalReportRow;
  });
}

async function loadRows(source: OperationalReportSource, farmId: string, today: string, customClient?: SupabaseClient): Promise<OperationalReportRow[]> {
  if (source === 'animals') return buildAnimalsRows(farmId, today, customClient);
  if (source === 'lot_history') {
    const [memberships, animals, lots] = await Promise.all([getLotMembershipHistoryForFarm(farmId, customClient), getAnimalsForFarm(farmId, customClient), getLotsForFarm(farmId, customClient)]);
    const animalById = new Map(animals.map((animal) => [animal.id, animal]));
    const lotById = new Map(lots.map((lot) => [lot.id, lot]));
    return memberships.map((membership) => ({
      animal: eventAnimalLabel(animalById.get(membership.animalId)?.earTag, animalById.get(membership.animalId)?.name),
      lot: lotById.get(membership.lotId)?.name ?? null, startedAt: membership.joinedAt.slice(0, 10),
      endedAt: membership.leftAt?.slice(0, 10) ?? null, status: membership.leftAt ? 'completed' : 'active',
    }));
  }
  if (source === 'grazing') {
    const [occupations, memberships, pastures, units] = await Promise.all([
      getGrazingOccupationHistoryForFarm(farmId, customClient), getLotMembershipHistoryForFarm(farmId, customClient), getPasturesForFarm(farmId, customClient), getOperationalUnitsForFarm(farmId, customClient),
    ]);
    const pastureById = new Map(pastures.map((pasture) => [pasture.id, pasture]));
    const unitById = new Map(units.map((unit) => [unit.id, unit]));
    return occupations.map((occupation) => {
      const pressure = calculateGrazingPressure(occupation, memberships, new Date().toISOString());
      const areaHectares = asReportNumber(occupation.areaHectares ?? (!occupation.sectorId && occupation.pastureId ? pastureById.get(occupation.pastureId)?.areaHectares : null));
      return {
        pasture: occupation.pastureId ? pastureById.get(occupation.pastureId)?.name ?? null : null,
        unit: unitById.get(occupation.operationalUnitId)?.name ?? null, sector: occupation.sectorName, lot: occupation.lotName,
        startedAt: occupation.startedAt.slice(0, 10), endedAt: occupation.endedAt?.slice(0, 10) ?? null,
        status: occupation.status, occupationKind: occupation.occupationKind, ...pressure, areaHectares,
        animalDaysPerHectare: pressure.animalDays !== null && areaHectares !== null && areaHectares > 0 ? pressure.animalDays / areaHectares : null,
        notes: occupation.notes,
      };
    });
  }
  if (source === 'breeding') {
    const events = await getBreedingEventsForFarm(farmId, customClient);
    return events.map((event) => ({
      animal: eventAnimalLabel(event.female?.earTag, event.female?.name), eventDate: event.eventDate,
      method: event.method, status: event.status,
      sire: eventAnimalLabel(event.sire?.earTag, event.sire?.name) ?? event.sireName,
      sireBreed: event.sireBreed, expectedCalving: event.expectedBirthDate,
      daysToCalving: event.expectedBirthDate ? dayDifference(today, event.expectedBirthDate) : null,
      notes: event.notes,
    }));
  }
  if (source === 'treatments') {
    const [records, animals] = await Promise.all([getTreatmentsForFarm(farmId, customClient), getAnimalsForFarm(farmId, customClient)]);
    const animalById = new Map(animals.map((animal) => [animal.id, animal]));
    return records.map((record) => ({
      animal: eventAnimalLabel(animalById.get(record.animalId)?.earTag, animalById.get(record.animalId)?.name),
      treatmentDate: record.treatmentDate, type: record.type, description: record.description,
      medication: record.medication?.name ?? null, dosage: record.dosage, status: record.status,
      withdrawalEndDate: record.withdrawalEndDate, administeredBy: record.administeredBy,
    }));
  }
  if (source === 'weights') {
    const records = await getWeightRecordsForFarm(farmId, customClient);
    return addGrowthMetrics(records).map((record) => ({
      previousWeight: record.previousWeight ?? null, previousWeightDate: record.previousWeightDate ?? null,
      intervalDays: record.intervalDays ?? null, gainKg: record.gainKg ?? null, dailyGain: record.dailyGain ?? null,
      dailyGainFromFirst: record.dailyGainFromFirst ?? null, estimatedInterval: record.estimatedInterval ?? false,
      animal: eventAnimalLabel(record.animal.earTag, record.animal.name), weightDate: record.weightDate,
      weightKg: record.weightKg, source: record.source, notes: record.notes,
    }));
  }
  if (source === 'economy') {
    const records = await getTransactionsForFarm(farmId, customClient);
    return records.map((record) => ({
      date: record.date, type: record.type, status: record.status, description: record.description,
      category: record.category, contact: record.contactName, amount: asReportNumber(record.totalAmount),
      currency: record.currency,
    }));
  }
  const records = await getDocumentsForFarm(farmId, customClient);
  return records.map((record) => ({
    title: record.title, type: record.documentType, status: record.status, date: record.documentDate,
    supplier: record.supplierName, customer: record.customerName, invoiceNumber: record.invoiceNumber,
    amount: asReportNumber(record.totalAmount), currency: record.currency,
  }));
}

export async function buildOperationalReportForFarm(
  farmId: string,
  input: unknown,
  locale: Locale = 'es',
): Promise<OperationalReportResult> {
  const config = validateOperationalReportConfig(input);
  const farm = selectCurrentUserFarm(await getCurrentUserFarms(), farmId);
  if (!farm) throw new Error('Farm not found');
  return buildOperationalReport(config, farmId, locale);
}

export async function buildScheduledOperationalReportForUser(farmId: string, userId: string, input: unknown, locale: Locale) {
  const admin = createAdminClient();
  const { data: farm, error } = await admin.from('farms').select('id').eq('id', farmId).is('deleted_at', null).maybeSingle();
  const { data: membership, error: membershipError } = await admin.from('farm_members').select('id').eq('farm_id', farmId).eq('user_id', userId).maybeSingle();
  if (error || membershipError || !farm || !membership) throw new Error('farm_permission_denied');
  const { data: { user }, error: userError } = await admin.auth.admin.getUserById(userId);
  if (userError || !user?.email) throw new Error('farm_permission_denied');
  const access = await resolveCommercialAccessByEmail(user.email, userId);
  if (!access.allowed || !['intermediate', 'premium', 'internal_unrestricted'].includes(access.planKey ?? '')) throw new Error('billing_feature_unavailable');
  return buildOperationalReport(validateOperationalReportConfig(input), farmId, locale, admin);
}

async function buildOperationalReport(config: OperationalReportConfig, farmId: string, locale: Locale, customClient?: SupabaseClient): Promise<OperationalReportResult> {
  const today = todayInMadrid();
  let rows = await loadRows(config.source, farmId, today, customClient);
  rows = applyOperationalReportFilters(rows, config.filters) as OperationalReportRow[];
  rows = sortRows(rows, config);
  const totalCount = rows.length;
  const notes: string[] = [];

  if (config.source === 'animals') {
    notes.push(locale === 'gl'
      ? 'Os datos reprodutivos, sanitarios e económicos son os rexistrados e confirmados nesta explotación.'
      : 'Los datos reproductivos, sanitarios y económicos son los registrados y confirmados en esta explotación.');
    if (config.columns.includes('needsMatingReview')) {
      notes.push(locale === 'gl'
        ? '“Sen monta anotada” indica que non consta en Gandeo unha monta posterior ao último parto; non demostra que non acontecese.'
        : '“Sin monta anotada” indica que no consta una monta posterior al último parto en Gandeo; no demuestra que no haya ocurrido.');
    }
    if (config.columns.includes('tgsLimitDate') || config.columns.includes('daysToTgsLimit')) {
      notes.push(locale === 'gl'
        ? 'O prazo de idade non certifica que o animal cumpra os demais requisitos de Ternera Gallega Suprema.'
        : 'El plazo de edad no certifica que el animal cumpla los demás requisitos de Ternera Gallega Suprema.');
    }
  }
  if (config.source === 'grazing') notes.push(locale === 'gl'
    ? 'Os animais-día calcúlanse coas pertenzas históricas rexistradas no lote. Non son UGM nin unha medida da produción de herba. Sen historial coincidente móstrase sen dato; as ocupacións activas calcúlanse ata agora.'
    : 'Los animales-día se calculan con las pertenencias históricas registradas en el lote. No son UGM ni una medida de la producción de hierba. Sin historial coincidente se muestra sin dato; las ocupaciones activas se calculan hasta ahora.');
  if (config.source === 'weights') notes.push(locale === 'gl'
    ? 'A GMD calcúlase entre datas diferentes. Os intervalos con pesos estimados están sinalados; a GMD desde o primeiro apunte non equivale á GMD desde o nacemento.'
    : 'La GMD se calcula entre fechas diferentes. Los intervalos con pesos estimados están señalados; la GMD desde el primer apunte no equivale a la GMD desde el nacimiento.');
  if (config.columns.some((column) => ['birthCount', 'liveCalves', 'stillbornCalves'].includes(column))) notes.push(locale === 'gl'
    ? 'O historial inclúe só partos e crías rexistrados. Unha morte non se atribúe automaticamente á nai; os ingresos das crías non equivalen á rendibilidade da nai.'
    : 'El historial incluye solo partos y crías registrados. Una muerte no se atribuye automáticamente a la madre; los ingresos de las crías no equivalen a la rentabilidad de la madre.');
  if (config.columns.includes('expectedCalving')) notes.push(locale === 'gl'
    ? 'Unha data prevista por cubrición é orientativa e non confirma unha xestación. O último diagnóstico e os partos posteriores condicionan a previsión.'
    : 'Una fecha prevista por cubrición es orientativa y no confirma una gestación. El último diagnóstico y los partos posteriores condicionan la previsión.');
  if (totalCount > maxReportRows) notes.push(locale === 'gl'
    ? `Amósanse os primeiros ${maxReportRows} resultados; aplica filtros para acoutar o informe.`
    : `Se muestran los primeros ${maxReportRows} resultados; aplica filtros para acotar el informe.`);

  const limited = rows.slice(0, maxReportRows);
  return {
    title: config.title,
    source: config.source,
    display: config.display,
    groupField: config.groupField ?? null,
    columns: config.columns,
    rows: limited.map((row) => Object.fromEntries(config.columns.map((column) => [column, (row[column] ?? null) as OperationalReportCell])) as OperationalReportRow),
    totalCount,
    truncated: totalCount > maxReportRows,
    generatedAt: new Date().toISOString(),
    notes,
  };
}
