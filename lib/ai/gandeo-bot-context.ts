import { getOperationalUnitsForFarm, getPastureSectorsForFarm, getGrazingOccupationHistoryForFarm } from '@/lib/domain/operations/operations.service';
import { getAlertsForFarm } from '@/lib/domain/alerts/alerts.service';
import { buildAnimalSummary, getAnimalsForFarm } from '@/lib/domain/animals/animal.service';
import { getCalendarEventsForFarm } from '@/lib/domain/calendar/calendar.service';
import { getContactsForFarm } from '@/lib/domain/contacts/contact.service';
import { getDocumentsForFarm } from '@/lib/domain/documents/document.service';
import { getFeedMovementsForFarm, getFeedProductsForFarm } from '@/lib/domain/feed/feed.service';
import {
  getAnimalFeedAssignmentsForFarm,
  getAnimalFeedOverridesForFarm,
  getAnimalFeedRecordsForFarm,
  getFeedPlanLotAssignmentsForFarm,
  getFeedPlansForFarm,
} from '@/lib/domain/feed/feed-plan.service';
import { getMedicationsForFarm, getTreatmentsForFarm } from '@/lib/domain/health/health.service';
import { getLotsForFarm, getLotMembershipHistoryForFarm } from '@/lib/domain/lots/lot.service';
import { getPastureRotationsForFarm, getPasturesForFarm } from '@/lib/domain/pastures/pasture.service';
import {
  getBirthsForFarm,
  getBreedingEventsForFarm,
  getHeatDetectionsForFarm,
  getPregnancyChecksForFarm,
} from '@/lib/domain/reproduction/reproduction.service';
import { getTransactionsForFarm } from '@/lib/domain/transactions/transaction.service';
import { getWeightRecordsForFarm } from '@/lib/domain/weight/weight.service';
import { getGestationEventsForFarm } from '@/lib/domain/reproduction/gestation-event.service';
import { getFarmProductionSettings } from '@/lib/domain/farms/farm.service';
import { getDairyOperationsSnapshot } from '@/lib/domain/dairy-core/dairy-core.service';
import { summarizeLatestConfirmedProductionDay } from '@/lib/domain/dairy-core/dairy-core.rules';
import { getDairyCommercialSnapshot } from '@/lib/domain/dairy-core/dairy-commercial.service';
import { getDairyAdvancedSnapshot } from '@/lib/domain/dairy-analytics/dairy-analytics.service';
import { getDairyProcessingSnapshot } from '@/lib/domain/dairy-processing/dairy-processing.service';
import { createClient } from '@/lib/supabase/server';
import {
  buildCurrentPregnancyLedger,
  formatGandeoBotCoverage,
} from '@/lib/ai/gandeo-bot-farm-context';
import {
  buildGandeoBotDairyContextSection,
  buildGandeoBotContextSection,
  buildGandeoBotFarmProfileSection,
  type GandeoBotContextLoadStatus,
  type GandeoBotFarmProfile,
} from '@/lib/ai/gandeo-bot-context-format';
import { getDairyDateScopes, selectDairyContextRows } from '@/lib/ai/dairy-context-selection.rules';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type Loader<T> = () => Promise<T>;
type LoadStates = Map<string, GandeoBotContextLoadStatus>;

function formatDate(value: string | null | undefined) {
  return value || 'sin fecha';
}

function formatMoney(value: number | string | null | undefined, currency = 'EUR') {
  const amount = Number(value ?? 0);

  if (!Number.isFinite(amount)) {
    return `0 ${currency}`;
  }

  return `${amount.toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

function formatNumber(value: number | string | null | undefined, unit = '') {
  const amount = Number(value ?? 0);

  if (!Number.isFinite(amount)) {
    return unit ? `0 ${unit}` : '0';
  }

  return `${amount.toLocaleString('es-ES', {
    maximumFractionDigits: 2,
  })}${unit ? ` ${unit}` : ''}`;
}

function compactText(value: string | null | undefined, fallback = 'sin detalle') {
  const text = value?.trim();
  if (!text) {
    return fallback;
  }

  return text.replace(/\s+/g, ' ').slice(0, 180);
}

function countBy<T>(items: T[], getKey: (item: T) => string | null | undefined) {
  return items.reduce<Record<string, number>>((acc, item) => {
    const key = getKey(item) || 'sin clasificar';
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
}

function formatCounts(counts: Record<string, number>) {
  const entries = Object.entries(counts);
  if (entries.length === 0) {
    return 'sin registros';
  }

  return entries.map(([key, value]) => `${key}: ${value}`).join(', ');
}

function getLoadStatus(value: unknown): GandeoBotContextLoadStatus {
  if (Array.isArray(value)) return value.length > 0 ? 'available' : 'empty';
  return value == null ? 'empty' : 'available';
}

async function safeLoad<T>(label: string, fallback: T, loader: Loader<T>, loadStates: LoadStates) {
  try {
    const value = await loader();
    loadStates.set(label, getLoadStatus(value));
    return value;
  } catch (error) {
    console.warn(`[gandeo-bot-context] ${label} unavailable`, error);
    loadStates.set(label, 'unavailable');
    return fallback;
  }
}

export async function buildGandeoBotFarmContext(
  farmId: string,
  farmName: string,
  customClient?: SupabaseClient,
  queryContext = '',
) {
  const supabase = customClient ?? await createClient();
  const loadStates: LoadStates = new Map();
  const load = <T>(label: string, fallback: T, loader: Loader<T>) => safeLoad(label, fallback, loader, loadStates);
  const farmProfile = await load('farm profile', null, async (): Promise<GandeoBotFarmProfile | null> => {
    const { data, error } = await supabase
      .from('farms')
      .select('name,rega,province,province_code,municipality,municipality_code,island_code,farm_type')
      .eq('id', farmId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      name: data.name,
      rega: data.rega,
      province: data.province,
      provinceCode: data.province_code,
      municipality: data.municipality,
      municipalityCode: data.municipality_code,
      islandCode: data.island_code,
      farmType: data.farm_type,
    };
  });
  const isDairyFarm = farmProfile?.farmType === 'dairy_cattle';

  const [
    animals,
    calendarEvents,
    transactions,
    documents,
    lots,
    treatments,
    medications,
    heatDetections,
    breedingEvents,
    pregnancyChecks,
    births,
    weightRecords,
    feedProducts,
    feedMovements,
    feedPlans,
    feedAssignments,
    feedPlanLotAssignments,
    feedOverrides,
    feedRecords,
    gestationEvents,
    alerts,
    pastures,
    pastureRotations,
    contacts,
    dairyContext,
    lotHistory,
    grazingHistory,
    operationalUnits,
    pastureSectors,
  ] = await Promise.all([
    load('animals', [], () => getAnimalsForFarm(farmId, customClient)),
    load('calendar events', [], () => getCalendarEventsForFarm(farmId, customClient)),
    load('transactions', [], () => getTransactionsForFarm(farmId, customClient)),
    load('documents', [], () => getDocumentsForFarm(farmId, customClient)),
    load('lots', [], () => getLotsForFarm(farmId, customClient)),
    load('treatments', [], () => getTreatmentsForFarm(farmId, customClient)),
    load('medications', [], () => getMedicationsForFarm(farmId, customClient)),
    load('heat detections', [], () => getHeatDetectionsForFarm(farmId, customClient)),
    load('breeding events', [], () => getBreedingEventsForFarm(farmId, customClient)),
    load('pregnancy checks', [], () => getPregnancyChecksForFarm(farmId, customClient)),
    load('births', [], () => getBirthsForFarm(farmId, customClient)),
    load('weight records', [], () => getWeightRecordsForFarm(farmId, customClient)),
    load('feed products', [], () => getFeedProductsForFarm(farmId, customClient)),
    load('feed movements', [], () => getFeedMovementsForFarm(farmId, customClient)),
    load('feed plans', [], () => getFeedPlansForFarm(farmId, customClient, true)),
    load('feed assignments', [], () => getAnimalFeedAssignmentsForFarm(farmId, customClient)),
    load('feed lot assignments', [], () => getFeedPlanLotAssignmentsForFarm(farmId, customClient)),
    load('feed overrides', [], () => getAnimalFeedOverridesForFarm(farmId, customClient)),
    load('feed records', [], () => getAnimalFeedRecordsForFarm(farmId, customClient)),
    load('gestation events', [], () => getGestationEventsForFarm(farmId, customClient)),
    load('alerts', [], () => getAlertsForFarm(farmId, true, 'es', customClient)),
    load('pastures', [], () => getPasturesForFarm(farmId, customClient)),
    load('pasture rotations', [], () => getPastureRotationsForFarm(farmId, customClient)),
    load('contacts', [], () => getContactsForFarm(farmId, customClient)),
    isDairyFarm
      ? load('dairy context', null, async () => {
        const settings = await getFarmProductionSettings(farmId, 'dairy_cattle', supabase);
        const [operations, commercial, advanced, processing] = await Promise.all([
          getDairyOperationsSnapshot(farmId, supabase),
          getDairyCommercialSnapshot(farmId, supabase),
          getDairyAdvancedSnapshot(farmId, supabase),
          settings.dairyProcessingEnabled ? getDairyProcessingSnapshot(farmId, supabase) : Promise.resolve(null),
        ]);
        return { settings, operations, commercial, advanced, processing };
      })
      : Promise.resolve(null),
    load('lot membership history', [], () => getLotMembershipHistoryForFarm(farmId, customClient)),
    load('grazing history', [], () => getGrazingOccupationHistoryForFarm(farmId, customClient)),
    load('operational units', [], () => getOperationalUnitsForFarm(farmId, customClient)),
    load('pasture sectors', [], () => getPastureSectorsForFarm(farmId, customClient)),
  ]);

  const now = new Date();
  const todayIso = now.toISOString().split('T')[0];
  const in7DaysIso = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const in30DaysIso = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const yearStartIso = `${now.getFullYear()}-01-01`;

  const animalSummary = loadStates.get('animals') !== 'unavailable' ? buildAnimalSummary(animals) : null;

  const transactionSummary = loadStates.get('transactions') !== 'unavailable'
    ? (() => {
      const month = now.getMonth();
      const year = now.getFullYear();
      const monthTransactions = transactions.filter((transaction) => {
        const txDate = transaction.date ? new Date(`${transaction.date}T00:00:00`) : new Date(transaction.createdAt);
        return transaction.status === 'confirmed' && txDate.getFullYear() === year && txDate.getMonth() === month;
      });
      const expensesMonth = monthTransactions
        .filter((transaction) => transaction.type === 'expense')
        .reduce((sum, transaction) => sum + Number(transaction.totalAmount), 0);
      const incomeMonth = monthTransactions
        .filter((transaction) => transaction.type === 'income')
        .reduce((sum, transaction) => sum + Number(transaction.totalAmount), 0);
      return { expensesMonth, incomeMonth, balanceMonth: incomeMonth - expensesMonth };
    })()
    : null;

  const healthSummary = loadStates.get('treatments') !== 'unavailable' && loadStates.get('medications') !== 'unavailable'
    ? {
      totalTreatments: treatments.length,
      pendingTreatments: treatments.filter((t) => t.status === 'scheduled').length,
      upcomingWithdrawals: treatments.filter(
        (t) => t.status === 'completed' && Boolean(t.withdrawalEndDate) && t.withdrawalEndDate! >= todayIso && t.withdrawalEndDate! <= in7DaysIso,
      ).length,
      totalMedications: medications.length,
    }
    : null;

  const reproductionSummary = loadStates.get('breeding events') !== 'unavailable' && loadStates.get('births') !== 'unavailable'
    ? {
      totalBreedingEvents: breedingEvents.length,
      confirmedPregnancies: breedingEvents.filter((event) => event.status === 'confirmed').length,
      pendingBirths: breedingEvents.filter(
        (event) => event.status === 'pending' && Boolean(event.expectedBirthDate) && event.expectedBirthDate! >= todayIso,
      ).length,
      totalBirthsThisYear: births.filter((birth) => birth.birthDate >= yearStartIso).length,
      upcomingExpectedBirths: breedingEvents.filter(
        (event) => event.status === 'confirmed' && Boolean(event.expectedBirthDate) && event.expectedBirthDate! >= todayIso && event.expectedBirthDate! <= in30DaysIso,
      ).length,
    }
    : null;

  const weightTrends = loadStates.get('weight records') !== 'unavailable'
    ? (() => {
      const byAnimal = new Map<string, typeof weightRecords>();
      for (const record of weightRecords) {
        const list = byAnimal.get(record.animalId);
        if (!list) byAnimal.set(record.animalId, [record]);
        else if (list.length < 2) list.push(record);
      }
      return Array.from(byAnimal.entries()).map(([animalId, recs]) => {
        const latest = recs[0];
        const previous = recs[1] ?? null;
        const changeKg = previous ? latest.weightKg - previous.weightKg : null;
        const changePercent = previous && previous.weightKg !== 0 ? (changeKg! / previous.weightKg) * 100 : null;
        return {
          recordId: latest.id,
          animalId,
          earTag: latest.animal.earTag || animalId.slice(0, 8),
          name: latest.animal.name ?? null,
          latestWeight: latest.weightKg,
          latestDate: latest.weightDate,
          previousWeight: previous?.weightKg ?? null,
          previousDate: previous?.weightDate ?? null,
          changeKg,
          changePercent,
        };
      });
    })()
    : [];

  const alertSummary = loadStates.get('alerts') !== 'unavailable'
    ? {
      totalUnresolved: alerts.length,
      urgentCount: alerts.filter((alert) => alert.priority === 'urgent').length,
      highCount: alerts.filter((alert) => alert.priority === 'high').length,
    }
    : null;

  if (isDairyFarm && dairyContext) {
    const hasDairyData = dairyContext.operations.production.length > 0
      || dairyContext.operations.samples.length > 0
      || dairyContext.operations.lactations.length > 0
      || dairyContext.operations.tanks.length > 0
      || dairyContext.operations.exclusions.length > 0
      || dairyContext.commercial.deliveries.length > 0
      || dairyContext.commercial.settlements.length > 0
      || dairyContext.commercial.contracts.length > 0
      || dairyContext.advanced.udderHealthEvents.length > 0
      || (dairyContext.processing?.batches.length ?? 0) > 0;
    if (!hasDairyData) loadStates.set('dairy context', 'empty');
  }

  const confirmedTransactions = transactions.filter((transaction) => transaction.status === 'confirmed');
  const draftTransactions = transactions.filter((transaction) => transaction.status === 'draft');
  const incomeTotal = confirmedTransactions
    .filter((transaction) => transaction.type === 'income')
    .reduce((sum, transaction) => sum + Number(transaction.totalAmount), 0);
  const expenseTotal = confirmedTransactions
    .filter((transaction) => transaction.type === 'expense')
    .reduce((sum, transaction) => sum + Number(transaction.totalAmount), 0);
  const defaultCurrency = transactions[0]?.currency ?? documents[0]?.currency ?? 'EUR';
  const currentPregnancyLedger = buildCurrentPregnancyLedger({
    animals,
    pregnancyChecks,
    breedingEvents,
    gestationEvents,
    births: births.map((birth) => ({ motherId: birth.motherId, birthDate: birth.birthDate })),
  });
  const unavailableSections = [...loadStates.entries()]
    .filter(([, status]) => status === 'unavailable')
    .map(([label]) => label);
  const coverage = formatGandeoBotCoverage({
    structuredRecords: unavailableSections.length === 0 ? 'complete' : 'partial',
    documentContents: 'metadata_only',
    unavailableSections,
  });
  const animalById = new Map(animals.map((animal) => [animal.id, animal]));
  const animalLabel = (animalId: string) => {
    const animal = animalById.get(animalId);
    return animal ? `${animal.earTag}${animal.name ? ` (${animal.name})` : ''}` : animalId;
  };
  const activeAnimals = animals.filter((animal) => animal.status === 'active');
  const activeBreedCounts = countBy(activeAnimals.filter((animal) => animal.breed), (animal) => animal.breed);
  const historicalBreedCounts = countBy(animals.filter((animal) => animal.status !== 'active' && animal.breed), (animal) => animal.breed);
  const lotPurposeLabel = (purpose: string) => ({
    fattening: 'cebo', breeding: 'reproducción', sales: 'ventas',
    quarantine: 'cuarentena', pasture: 'pastoreo', other: 'otra finalidad',
  } as Record<string, string>)[purpose] ?? 'otra finalidad';
  const referenceDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  const dairyDateScopes = getDairyDateScopes(queryContext, referenceDate);
  const normalizedQueryContext = queryContext.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
  const requestedAnimalIds = new Set(animals.filter((animal) => {
    const earTag = animal.earTag?.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
    const name = animal.name?.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
    return Boolean((earTag && earTag.length >= 4 && normalizedQueryContext.includes(earTag))
      || (name && name.length >= 4 && normalizedQueryContext.includes(name)));
  }).map((animal) => animal.id));
  const dairySelection = dairyContext ? {
    lactations: selectDairyContextRows(
      dairyContext.operations.lactations,
      (lactation) => lactation.startDate,
      dairyDateScopes,
      12,
      dairyContext.operations.lactations.filter((item) => item.status === 'active' || item.status === 'dry' || requestedAnimalIds.has(item.animalId)),
    ),
    production: selectDairyContextRows(
      dairyContext.operations.production,
      (record) => record.recordDate,
      dairyDateScopes,
      24,
      (() => {
        const latestConfirmedDate = dairyContext.operations.production.find((record) => record.status === 'confirmed')?.recordDate;
        return [
          ...dairyContext.operations.production.filter((record) => latestConfirmedDate && record.status === 'confirmed' && record.recordDate === latestConfirmedDate),
          ...dairyContext.operations.production.filter((record) => record.animalId && requestedAnimalIds.has(record.animalId)),
        ];
      })(),
    ),
    samples: selectDairyContextRows(
      dairyContext.operations.samples,
      (record) => record.sampledAt,
      dairyDateScopes,
      12,
      dairyContext.operations.samples.filter((record) => record.animalId && requestedAnimalIds.has(record.animalId)),
    ),
    deliveries: selectDairyContextRows(dairyContext.commercial.deliveries, (delivery) => delivery.collectedAt, dairyDateScopes, 16),
    settlements: selectDairyContextRows(dairyContext.commercial.settlements, (settlement) => settlement.periodEnd, dairyDateScopes, 8),
    contracts: selectDairyContextRows(dairyContext.commercial.contracts, (contract) => contract.validFrom, dairyDateScopes, 12),
  } : null;
  const latestConfirmedMilkDay = dairyContext
    ? summarizeLatestConfirmedProductionDay(dairyContext.operations.production)
    : null;
  const currentPregnancyLine = unavailableSections.some((label) => ['animals', 'pregnancy checks', 'births', 'breeding events', 'gestation events'].includes(label))
    ? 'no disponible; no permite afirmar cuántas vacas están preñadas'
    : `${currentPregnancyLedger.count}`;
  const section = (content: string, labels: string[]) => {
    const [title, ...lines] = content.split('\n');
    return buildGandeoBotContextSection({
      title,
      loads: labels.map((label) => ({ label, status: loadStates.get(label) ?? 'unavailable' })),
      lines,
    });
  };

  const sections = [
    `Explotación: ${farmName}`,
    buildGandeoBotFarmProfileSection(farmProfile),
    coverage,
    section([
      'Animales',
      `- Activos: ${animalSummary?.active ?? animals.filter((animal) => animal.status === 'active').length}`,
      `- Histórico total: ${animalSummary?.total ?? animals.length}`,
      `- Sexo en activos: ${animalSummary?.female ?? 0} hembras, ${animalSummary?.male ?? 0} machos`,
      `- Estados: ${formatCounts(countBy(animals, (animal) => animal.status))}`,
      `- Razas en animales activos (${activeAnimals.length}): ${formatCounts(activeBreedCounts)}`,
      `- Razas en animales inactivos/históricos (${animals.length - activeAnimals.length}): ${formatCounts(historicalBreedCounts)}`,
      `- Fichas completas (${animals.length}):`,
      ...animals.map((animal) => `  ${animal.earTag}${animal.name ? ` (${animal.name})` : ''} | id ${animal.id} | ${animal.sex} | ${animal.status} | raza ${animal.breed ?? 'sin datos'} | nacimiento ${formatDate(animal.birthDate)} | entrada ${formatDate(animal.entryDate)} | salida ${formatDate(animal.exitDate)} | lote ${animal.lotId ?? 'sin lote'} | origen ${animal.origin ?? 'sin datos'} | madre ${animal.motherEarTag ?? 'sin datos'} | IXP ${animal.ixpStatus}${animal.ixpDate ? ` (${animal.ixpDate})` : ''} | notas ${compactText(animal.notes)}`),
    ].join('\n'), ['animals']),
    ...(isDairyFarm ? [buildGandeoBotDairyContextSection({
      status: loadStates.get('dairy context') ?? 'unavailable',
      lines: dairyContext && dairySelection ? [
        `- Las lecturas estructuradas de esta explotación están paginadas y completas al momento de la consulta. Periodos mencionados en los últimos turnos: ${dairyDateScopes.map((scope) => `${scope.year ?? 'cualquier año'}-${scope.month ?? 'cualquier mes'}-${scope.day ?? 'cualquier día'}${scope.throughDate ? ` hasta ${scope.throughDate}` : ''}`).join(', ') || 'ninguno'}; los detalles se completan con filas recientes.`,
        `- Producción confirmada histórica: ${formatNumber(dairyContext.operations.summary.production.liters, 'l')} en ${dairyContext.operations.production.filter((record) => record.status === 'confirmed').length} registros.`,
        `- Último día con producción confirmada: ${latestConfirmedMilkDay ? `${latestConfirmedMilkDay.date}, ${latestConfirmedMilkDay.recordCount} registros, ${formatNumber(latestConfirmedMilkDay.aggregate.liters, 'l')} (${latestConfirmedMilkDay.aggregate.source})` : 'sin registros confirmados'}.`,
        `- Vacas en lactación según lactaciones activas: ${dairyContext.operations.summary.cowsInMilk}.`,
        `- Separaciones de leche activas: ${dairyContext.operations.summary.activeExclusions}.`,
        `- Tanques (${dairyContext.commercial.tanks.length}): ${dairyContext.commercial.tanks.map((tank) => `${tank.name} | ${tank.capacityLiters} l | estado ${tank.status} | objetivo ${tank.targetTemperatureC ?? 'sin dato'} °C`).join('; ') || 'sin registros'}.`,
        `- Lactaciones por estado: ${formatCounts(countBy(dairyContext.operations.lactations, (item) => item.status))}; detalle ${dairySelection.lactations.rows.length} de ${dairySelection.lactations.totalMatching}, ${dairySelection.lactations.omitted} omitidas${dairyDateScopes.length ? `, ${dairySelection.lactations.periodMatches} del periodo pedido` : ''}:`,
        ...dairySelection.lactations.rows.map((item) => `  Lactación${item.status !== 'active' && item.status !== 'dry' ? ' histórica' : ''} | ${animalLabel(item.animalId)} | número ${item.lactationNumber} | inicio ${formatDate(item.startDate)} | estado ${item.status} | secado ${formatDate(item.dryDate)} | cierre ${formatDate(item.closedDate)}`),
        `- Producción detallada: ${dairySelection.production.rows.length} filas incluidas de ${dairySelection.production.totalMatching}; ${dairySelection.production.omitted} fuera del detalle${dairyDateScopes.length ? `; ${dairySelection.production.periodMatches} coinciden con los periodos consultados` : ''}.`,
        ...dairySelection.production.rows.map((record) => `  Producción | ${record.recordDate} | ${record.status} | ${record.scope} | ${record.shift} | ${formatNumber(record.liters, 'l')} | animal ${record.animalId ? animalLabel(record.animalId) : 'sin animal'} | tanque ${record.tankId ? dairyContext.commercial.tanks.find((tank) => tank.id === record.tankId)?.name ?? record.tankId : 'sin tanque'} | origen ${record.source}`),
        `- Analíticas detalladas: ${dairySelection.samples.rows.length} filas incluidas de ${dairySelection.samples.totalMatching}; ${dairySelection.samples.omitted} fuera del detalle${dairyDateScopes.length ? `; ${dairySelection.samples.periodMatches} coinciden con los periodos consultados` : ''}. Última confirmada: ${dairyContext.operations.summary.latestSample ? `${formatDate(dairyContext.operations.summary.latestSample.sampledAt)}; grasa ${dairyContext.operations.summary.latestSample.fatPercent ?? 'sin datos'}%; proteína ${dairyContext.operations.summary.latestSample.proteinPercent ?? 'sin datos'}%; células somáticas ${dairyContext.operations.summary.latestSample.somaticCellsPerMl ?? 'sin datos'}/ml` : 'sin datos'}.`,
        ...dairySelection.samples.rows.map((sample) => `  Analítica | ${sample.sampledAt} | ${sample.status} | ${sample.context} | laboratorio ${sample.laboratory ?? 'sin datos'} | animal ${sample.animalId ? animalLabel(sample.animalId) : 'sin animal'} | grasa ${sample.fatPercent ?? 'sin datos'}% | proteína ${sample.proteinPercent ?? 'sin datos'}% | RCS ${sample.somaticCellsPerMl ?? 'sin datos'}/ml | bacterias ${sample.bacteriaCfuPerMl ?? 'sin datos'}/ml | inhibidores ${sample.inhibitorsStatus ?? 'sin datos'}`),
        `- Recogidas detalladas: ${dairySelection.deliveries.rows.length} filas incluidas de ${dairySelection.deliveries.totalMatching}; ${dairySelection.deliveries.omitted} fuera del detalle${dairyDateScopes.length ? `; ${dairySelection.deliveries.periodMatches} coinciden con los periodos consultados` : ''}.`,
        ...dairySelection.deliveries.rows.map((delivery) => `  Recogida | ${delivery.collectedAt} | ${delivery.status} | ${formatNumber(delivery.liters, 'l')} | albarán ${delivery.receiptNumber ?? 'sin número'} | temperatura ${delivery.temperatureC ?? 'sin dato'} °C | inhibidores ${delivery.inhibitorsStatus ?? 'sin dato'} | tanques ${delivery.tankIds.map((id) => dairyContext.commercial.tanks.find((tank) => tank.id === id)?.name ?? id).join(', ') || 'sin dato'}`),
        `- Liquidaciones detalladas: ${dairySelection.settlements.rows.length} filas incluidas de ${dairySelection.settlements.totalMatching}; ${dairySelection.settlements.omitted} fuera del detalle${dairyDateScopes.length ? `; ${dairySelection.settlements.periodMatches} coinciden con los periodos consultados` : ''}. El precio efectivo registrado es total liquidado dividido entre litros del periodo y no define por sí solo otro concepto contable de «neto».`,
        ...dairySelection.settlements.rows.map((settlement) => `  Liquidación | ${settlement.periodStart} a ${settlement.periodEnd} | ${settlement.status} | ${formatNumber(settlement.settledLiters, 'l')} | total ${formatMoney(settlement.totalAmount)} | precio efectivo registrado ${settlement.effectivePricePerLiter.toFixed(4)} €/l`),
        `- Contratos detallados: ${dairySelection.contracts.rows.length} de ${dairySelection.contracts.totalMatching}; ${dairySelection.contracts.omitted} omitidos${dairyDateScopes.length ? `; ${dairySelection.contracts.periodMatches} coinciden con los periodos consultados` : ''}.`,
        ...dairySelection.contracts.rows.map((contract) => `  Contrato | ${contract.status} | vigencia ${formatDate(contract.validFrom)} a ${formatDate(contract.validTo)} | precio ${contract.priceType ?? 'sin datos'}`),
        `- Separaciones activas y recientes: ${dairyContext.operations.exclusions.filter((item) => item.status === 'active').length} activas; detalle activo y de hasta 12 recientes:`,
        ...[...dairyContext.operations.exclusions.filter((item) => item.status === 'active'), ...dairyContext.operations.exclusions.filter((item) => item.status !== 'active' && requestedAnimalIds.has(item.animalId)), ...dairyContext.operations.exclusions.filter((item) => item.status !== 'active').slice(0, 12)]
          .map((item) => `  Separación | ${animalLabel(item.animalId)} | estado ${item.status} | destino ${item.destination} | inicio ${item.startsAt} | fin esperado ${formatDate(item.expectedEndsAt)} | fin real ${formatDate(item.actualEndsAt)} | motivo ${compactText(item.reason)}`),
        `- Cobertura de producción a 30 días: ${dairyContext.advanced.analytics.production.coverage30DaysPercent}%; estado ${dairyContext.advanced.analytics.production.status}.`,
        `- Margen derivado por litro: ${dairyContext.advanced.analytics.margin.marginCentsPerLiter ?? 'datos insuficientes'} céntimos/l.`,
        `- Observaciones de ubre: ${dairyContext.advanced.udderHealthEvents.length}; son observaciones y no diagnósticos veterinarios.`,
        `- Escenarios de previsión: ${dairyContext.advanced.forecasts.length}; son orientativos y dependen de supuestos editables.`,
        `- Transformación de leche: ${dairyContext.settings.dairyProcessingEnabled ? `${dairyContext.processing?.products.length ?? 0} productos y ${dairyContext.processing?.batches.length ?? 0} elaboraciones` : 'no activada'}.`,
        '- Límites: el contexto es de solo lectura; no confirma registros, no diagnostica y no valida cumplimiento APPCC, higiene, etiquetado ni aptitud para la venta.',
      ] : [],
    })] : []),
    section([
      'Finanzas y transacciones',
      `- Mes actual confirmado: ingresos ${formatMoney(transactionSummary?.incomeMonth, defaultCurrency)}, gastos ${formatMoney(transactionSummary?.expensesMonth, defaultCurrency)}, balance ${formatMoney(transactionSummary?.balanceMonth, defaultCurrency)}`,
      `- Total histórico confirmado: ingresos ${formatMoney(incomeTotal, defaultCurrency)}, gastos ${formatMoney(expenseTotal, defaultCurrency)}, margen ${formatMoney(incomeTotal - expenseTotal, defaultCurrency)}`,
      `- Transacciones: ${transactions.length} totales, ${confirmedTransactions.length} confirmadas, ${draftTransactions.length} borradores`,
      `- Categorías: ${formatCounts(countBy(transactions, (transaction) => transaction.category))}`,
      `- Detalle completo de transacciones (${transactions.length}):`,
      ...transactions.map((transaction) => `  ${formatDate(transaction.date)} | id ${transaction.id} | ${transaction.type} | ${transaction.status} | ${transaction.category} | ${formatMoney(transaction.totalAmount, transaction.currency)} | ${compactText(transaction.description)}${transaction.contactName ? ` | contacto ${transaction.contactName}` : ''}${transaction.documentId ? ` | documento ${transaction.documentId}` : ''}${transaction.notes ? ` | notas ${compactText(transaction.notes)}` : ''}`),
    ].join('\n'), ['transactions']),
    section([
      'Documentos e inbox',
      `- Documentos: ${documents.length}`,
      `- Estados: ${formatCounts(countBy(documents, (document) => document.status))}`,
      `- Tipos: ${formatCounts(countBy(documents, (document) => document.documentType))}`,
      `- Canales: ${formatCounts(countBy(documents, (document) => document.sourceChannel))}`,
      `- Detalle completo de documentos (${documents.length}); el archivo original no está cargado en Gandiño:`,
      ...documents.map((document) => `  ${formatDate(document.documentDate ?? document.createdAt)} | id ${document.id} | ${document.documentType} | ${document.status} | ${compactText(document.title)} | proveedor ${document.supplierName ?? 'sin datos'} | cliente ${document.customerName ?? 'sin datos'} | factura ${document.invoiceNumber ?? 'sin datos'} | total ${document.totalAmount ? formatMoney(document.totalAmount, document.currency) : 'sin datos'} | canal ${document.sourceChannel} | archivos ${document.files.map((file) => file.originalFilename).join(', ') || 'sin archivos'}${document.notes ? ` | notas ${compactText(document.notes)}` : ''}`),
    ].join('\n'), ['documents']),
    section([
      'Lotes, alimentación y pastos',
      `- Lotes completos (${lots.length}):`,
      ...lots.map((lot) => `  ${lot.name} | id ${lot.id} | finalidad registrada ${lotPurposeLabel(lot.purpose)} | ${lot.status} | ${lot.activeAnimalCount ?? 0} animales activos con pertenencia abierta | ${compactText(lot.description)}`),
      `- Las fichas de animales también conservan el campo histórico animals.lot_id: ${formatCounts(countBy(activeAnimals.filter((animal) => animal.lotId), (animal) => lots.find((lot) => lot.id === animal.lotId)?.name ?? animal.lotId))}. Puede diferir del historial de pertenencias abiertas; son fuentes distintas y no se reconcilian automáticamente.`,
      '- La finalidad mostrada procede del campo del lote; no se deduce por el nombre, las notas o el historial de animales.',
      `- Pertenencia histórica a lotes (${lotHistory.length}):`,
      ...lotHistory.map((membership) => `  animal ${animalLabel(membership.animalId)} | lote ${membership.lotId} | entrada ${membership.joinedAt} | salida ${membership.leftAt ?? 'abierta'}`),
      `- Unidades operativas (${operationalUnits.length}):`,
      ...operationalUnits.map((unit) => `  ${unit.name} | id ${unit.id} | superficie ${unit.areaHectares ?? 'sin datos'} ha`),
      `- Sectores activos (${pastureSectors.length}):`,
      ...pastureSectors.map((sector) => `  ${sector.name} | id ${sector.id} | unidad ${sector.operationalUnitId}`),
      `- Ocupaciones históricas (${grazingHistory.length}):`,
      ...grazingHistory.map((occupation) => `  id ${occupation.id} | unidad ${occupation.operationalUnitId} | parcela ${occupation.pastureId ?? 'sin parcela'} | sector ${occupation.sectorId ?? 'sin sector'} | lote ${occupation.lotId ?? 'sin lote'} | ${occupation.startedAt}-${occupation.endedAt ?? 'abierta'} | ${occupation.status}`),
      `- Productos de alimentación completos (${feedProducts.length}):`,
      ...feedProducts.map((product) => `  ${product.name} | id ${product.id} | proveedor ${product.supplierName ?? 'sin datos'} | stock ${formatNumber(product.stockKg, 'kg')} | consumo diario ${product.dailyConsumptionKg ? formatNumber(product.dailyConsumptionKg, 'kg') : 'sin datos'} | ${compactText(product.notes)}`),
      `- Movimientos de alimentación completos (${feedMovements.length}):`,
      ...feedMovements.map((movement) => `  ${formatDate(movement.movementDate)} | id ${movement.id} | producto ${movement.productId} | ${movement.type} | ${formatNumber(movement.quantityKg, 'kg')} | ${compactText(movement.notes)}`),
      `- Planes de alimentación completos (${feedPlans.length}):`,
      ...feedPlans.map((plan) => `  ${plan.name} | id ${plan.id} | etapa ${plan.stage} | ${plan.active ? 'activo' : 'inactivo'} | ${compactText(plan.notes)} | líneas: ${plan.lines.map((line) => `${line.productName ?? line.feedProductId}, cantidad ${line.quantityKgPerDay ?? 'a voluntad'} ${line.quantityUnit}, frecuencia ${line.frequency}, alcance ${line.quantityScope}${line.schedule ? `, horario ${line.schedule}` : ''}`).join('; ') || 'sin líneas'}`),
      `- Asignaciones individuales de alimentación completas (${feedAssignments.length}):`,
      ...feedAssignments.map((assignment) => `  ${assignment.animalLabel ?? animalLabel(assignment.animalId)} | plan ${assignment.feedPlanName ?? assignment.feedPlanId} | ${formatDate(assignment.startDate)}-${formatDate(assignment.endDate)}`),
      `- Asignaciones de alimentación por lote completas (${feedPlanLotAssignments.length}):`,
      ...feedPlanLotAssignments.map((assignment) => `  ${assignment.lotName ?? assignment.lotId} | plan ${assignment.feedPlanName ?? assignment.feedPlanId} | ${formatDate(assignment.startDate)}-${formatDate(assignment.endDate)}`),
      `- Excepciones individuales de alimentación completas (${feedOverrides.length}):`,
      ...feedOverrides.map((override) => `  ${override.animalLabel ?? animalLabel(override.animalId)} | producto ${override.productName ?? override.feedProductId} | ${formatDate(override.startDate)}-${formatDate(override.endDate)} | ${formatNumber(override.quantityKgPerDay, 'kg/día')} | motivo ${compactText(override.reason)}`),
      `- Registros puntuales de alimentación completos (${feedRecords.length}):`,
      ...feedRecords.map((record) => `  ${formatDate(record.recordDate)} | animal ${animalLabel(record.animalId)} | producto ${record.productNameSnapshot ?? record.feedProductId ?? 'sin datos'} | cantidad ${record.quantityKg ?? 'sin datos'} kg | opción ${record.optionCode ?? 'sin datos'} | ${compactText(record.notes)}`),
      `- Pastos completos (${pastures.length}):`,
      ...pastures.map((pasture) => `  ${pasture.name} | id ${pasture.id} | ${pasture.areaHectares ? `${pasture.areaHectares} ha` : 'superficie sin datos'} | lote ${pasture.currentLotName ?? 'sin lote'} | estado ${pasture.pastureStatus ?? 'sin datos'} | vallado ${pasture.fencingStatus ?? 'sin datos'} | catastro ${pasture.cadastralReference ?? 'sin datos'} | municipio ${pasture.municipality ?? 'sin datos'} | ${compactText(pasture.notes)}`),
      `- Rotaciones completas (${pastureRotations.length}):`,
      ...pastureRotations.map((rotation) => `  ${rotation.lotName ?? 'lote'} | parcela ${rotation.pastureId} | ${formatDate(rotation.startDate)}-${formatDate(rotation.endDate)} | ${compactText(rotation.notes)}`),
    ].join('\n'), ['lot membership history', 'grazing history', 'operational units', 'pasture sectors', 'lots', 'feed products', 'feed movements', 'feed plans', 'feed assignments', 'feed lot assignments', 'feed overrides', 'feed records', 'pastures', 'pasture rotations']),
    section([
      'Sanidad',
      `- Resumen: ${healthSummary ? `${healthSummary.totalTreatments} tratamientos, ${healthSummary.pendingTreatments} pendientes, ${healthSummary.upcomingWithdrawals} retiradas próximas, ${healthSummary.totalMedications} medicamentos` : 'sin resumen disponible'}`,
      `- Tratamientos completos (${treatments.length}):`,
      ...treatments.map((treatment) => `  ${formatDate(treatment.treatmentDate)} | id ${treatment.id} | animal ${animalLabel(treatment.animalId)} | ${treatment.type} | ${treatment.status} | ${compactText(treatment.description)} | dosis ${treatment.dosage ?? 'sin datos'} | medicamento ${treatment.medication?.name ?? 'sin datos'} | retirada ${formatDate(treatment.withdrawalEndDate)} | ${compactText(treatment.notes)}`),
      `- Medicamentos completos (${medications.length}):`,
      ...medications.map((medication) => `  ${medication.name} | id ${medication.id} | principio activo ${medication.activeIngredient ?? 'sin datos'} | fabricante ${medication.manufacturer ?? 'sin datos'} | retirada carne ${medication.withdrawalDaysMeat ?? 'sin datos'} días | unidad ${medication.unit} | ${compactText(medication.notes)}`),
    ].join('\n'), ['treatments', 'medications']),
    section([
      'Reproducción',
      `- Gestaciones actuales calculadas por animal: ${currentPregnancyLine}`,
      `- Vacas con gestación actual: ${currentPregnancyLedger.pregnancies.map((pregnancy) => `${pregnancy.earTag}${pregnancy.name ? ` (${pregnancy.name})` : ''}, diagnóstico ${formatDate(pregnancy.checkDate)}, parto previsto ${formatDate(pregnancy.expectedBirthDate)}`).join('; ') || 'sin registros confirmados'}`,
      `- Advertencias del cálculo reproductivo: ${currentPregnancyLedger.warnings.join(', ') || 'ninguna'}`,
      `- Resumen administrativo (no usar para contar vacas): ${reproductionSummary ? `${reproductionSummary.totalBreedingEvents} cubriciones/inseminaciones, ${reproductionSummary.confirmedPregnancies} eventos de cubrición confirmados, ${reproductionSummary.pendingBirths} partos pendientes, ${reproductionSummary.totalBirthsThisYear} partos este año, ${reproductionSummary.upcomingExpectedBirths} partos próximos` : 'sin resumen disponible'}`,
      `- Celos completos (${heatDetections.length}):`,
      ...heatDetections.map((heat) => `  ${formatDate(heat.detectionDate)} | id ${heat.id} | animal ${animalLabel(heat.animalId)} | ${heat.intensity}${heat.method ? ` | método ${heat.method}` : ''} | fin previsto ${formatDate(heat.expectedHeatEnd)} | ${compactText(heat.notes)}`),
      `- Cubriciones completas (${breedingEvents.length}):`,
      ...breedingEvents.map((event) => `  ${formatDate(event.eventDate)} | id ${event.id} | hembra ${event.female?.earTag ?? animalLabel(event.femaleId)} | ${event.method} | ${event.status} | toro ${event.sire?.earTag ?? event.sireName ?? 'sin datos'} | raza toro ${event.sireBreed ?? 'sin datos'} | parto previsto ${formatDate(event.expectedBirthDate)} | ${compactText(event.notes)}`),
      `- Diagnósticos completos (${pregnancyChecks.length}):`,
      ...pregnancyChecks.map((check) => `  ${formatDate(check.checkDate)} | id ${check.id} | animal ${check.animal?.earTag ?? animalLabel(check.animalId)}${check.animal?.name ? ` (${check.animal.name})` : ''} | ${check.result} | método ${check.method ?? 'sin datos'} | parto previsto ${formatDate(check.expectedBirthDate)} | ${compactText(check.notes)}`),
      `- Partos completos (${births.length}):`,
      ...births.map((birth) => `  ${formatDate(birth.birthDate)} | id ${birth.id} | madre ${birth.mother?.earTag ?? animalLabel(birth.motherId)} | ${birth.deliveryType} | crías (${birth.offspring?.length ?? 0}): ${birth.offspring?.map((offspring) => `${offspring.animal?.earTag ?? offspring.animalId}${offspring.animal?.name ? ` (${offspring.animal.name})` : ''}, ${offspring.sex}, ${offspring.outcome}${offspring.weightKg == null ? '' : `, ${formatNumber(offspring.weightKg, 'kg')}`}`).join('; ') || 'sin crías vinculadas'} | ${compactText(birth.complications)} | ${compactText(birth.notes)}`),
      `- Eventos avanzados de gestación completos (${gestationEvents.length}):`,
      ...gestationEvents.map((event) => `  ${formatDate(event.eventDate)} | id ${event.id} | animal ${event.animalLabel ?? animalLabel(event.animalId)} | ${event.eventType} | resultado ${event.outcome ?? 'sin datos'} | detalles ${compactText(JSON.stringify(event.details))} | ${compactText(event.notes)}`),
    ].join('\n'), ['heat detections', 'breeding events', 'pregnancy checks', 'births', 'gestation events']),
    section([
      'Pesajes y crecimiento',
      `- Pesajes registrados: ${weightRecords.length}`,
      `- Pesajes completos (${weightRecords.length}):`,
      ...weightRecords.map((record) => `  ${formatDate(record.weightDate)} | id ${record.id} | animal ${record.animal.earTag}${record.animal.name ? ` (${record.animal.name})` : ''} | ${formatNumber(record.weightKg, 'kg')} | origen ${record.source} | ${compactText(record.notes)}`),
      `- Tendencias completas (${weightTrends.length}):`,
      ...weightTrends.map((trend) => `  ${trend.earTag}${trend.name ? ` (${trend.name})` : ''} | último ${formatNumber(trend.latestWeight, 'kg')} el ${formatDate(trend.latestDate)} | anterior ${formatNumber(trend.previousWeight, 'kg')} el ${formatDate(trend.previousDate)} | cambio ${formatNumber(trend.changeKg, 'kg')} (${formatNumber(trend.changePercent, '%')})`),
    ].join('\n'), ['weight records']),
    section([
      'Alertas, calendario, contactos y ayudas',
      `- Alertas pendientes: ${alertSummary?.totalUnresolved ?? alerts.length}; urgentes ${alertSummary?.urgentCount ?? 0}, altas ${alertSummary?.highCount ?? 0}`,
      `- Alertas completas (${alerts.length}):`,
      ...alerts.map((alert) => `  ${formatDate(alert.dueDate)} | id ${alert.id} | ${alert.priority} | ${alert.category} | ${compactText(alert.title)} | ${compactText(alert.description)}`),
      `- Calendario completo (${calendarEvents.length}):`,
      ...calendarEvents.map((event) => `  ${formatDate(event.date)}${event.time ? ` ${event.time}` : ''} | id ${event.id} | ${event.type} | ${compactText(event.title)}${event.description ? ` | ${compactText(event.description)}` : ''}`),
      `- Contactos completos (${contacts.length}); tipos ${formatCounts(countBy(contacts, (contact) => contact.type))}:`,
      ...contacts.map((contact) => `  ${contact.name} | id ${contact.id} | ${contact.type} | NIF ${contact.taxId ?? 'sin datos'} | email ${contact.email ?? 'sin datos'} | teléfono ${contact.phone ?? 'sin datos'} | ${compactText(contact.notes)}`),
    ].join('\n'), ['alerts', 'calendar events', 'contacts']),
  ];

  return sections.join('\n\n');
}
