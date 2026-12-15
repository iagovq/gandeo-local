import 'server-only';

import {
  getAnimalsForFarm,
} from '@/lib/domain/animals/animal.service';
import { getAlertsForFarm } from '@/lib/domain/alerts/alerts.service';
import { getCalendarEventsForFarm } from '@/lib/domain/calendar/calendar.service';
import { getCuadernoEntriesForFarm } from '@/lib/domain/cuaderno/cuaderno.service';
import { getDocumentsForFarm } from '@/lib/domain/documents/document.service';
import { getFeedMovementsForFarm, getFeedProductsForFarm } from '@/lib/domain/feed/feed.service';
import {
  getAnimalFeedAssignmentsForFarm,
  getAnimalFeedOverridesForFarm,
  getAnimalFeedRecordsForFarm,
  getFeedPlanLotAssignmentsForFarm,
  getFeedPlansForFarm,
} from '@/lib/domain/feed/feed-plan.service';
import { getCurrentUserFarms, getFarmProductionSettings } from '@/lib/domain/farms/farm.service';
import { getDairyOperationsSnapshot } from '@/lib/domain/dairy-core/dairy-core.service';
import { getDairyCommercialSnapshot } from '@/lib/domain/dairy-core/dairy-commercial.service';
import { getDairyAdvancedSnapshot } from '@/lib/domain/dairy-analytics/dairy-analytics.service';
import { getDairyProcessingSnapshot } from '@/lib/domain/dairy-processing/dairy-processing.service';
import {
  getHealthSummary,
  getMedicationsForFarm,
  getTreatmentsForFarm,
} from '@/lib/domain/health/health.service';
import { getActiveLotMembershipsForFarm, getLotsForFarm } from '@/lib/domain/lots/lot.service';
import {
  getFieldActivitiesForFarm,
  getGrazingOccupationsForFarm,
  getOperationalUnitPastureLinksForFarm,
  getOperationalUnitsForFarm,
  getPastureSectorsForFarm,
} from '@/lib/domain/operations/operations.service';
import { getPastureRotationsForFarm, getPasturesForFarm } from '@/lib/domain/pastures/pasture.service';
import {
  getBirthsForFarm,
  getBreedingEventsForFarm,
  getHeatDetectionsForFarm,
  getPregnancyChecksForFarm,
  getReproductionSummary,
} from '@/lib/domain/reproduction/reproduction.service';
import { getGestationEventsForFarm } from '@/lib/domain/reproduction/gestation-event.service';
import {
  getAnimalEconomicsForFarm,
  getTransactionSummaryForFarm,
  getTransactionsForFarm,
} from '@/lib/domain/transactions/transaction.service';
import { getWeightRecordsForFarm } from '@/lib/domain/weight/weight.service';
import type { Locale } from '@/lib/i18n/config';
import {
  OFFLINE_SNAPSHOT_SCHEMA_VERSION,
  redactOfflineDocuments,
  selectSnapshotFarm,
  type OfflineFarmSnapshot,
  type OfflineAnimalRecord,
  type OfflineEconomySnapshot,
  type OfflineFarmRecord,
  type OfflineSnapshotSection,
  type OfflineCuadernoRecord,
  type OfflineWeightRecord,
  type OfflineSnapshotSourceStatus,
  type OfflineDairySnapshot,
} from '@/lib/offline/offline-snapshot';

type SectionResult<T> = {
  value: T;
  status: OfflineSnapshotSourceStatus;
};

type HealthSnapshot = {
  medications: Awaited<ReturnType<typeof getMedicationsForFarm>>;
  treatments: Awaited<ReturnType<typeof getTreatmentsForFarm>>;
  summary: Awaited<ReturnType<typeof getHealthSummary>> | null;
};

type ReproductionSnapshot = {
  heatDetections: Awaited<ReturnType<typeof getHeatDetectionsForFarm>>;
  breedingEvents: Awaited<ReturnType<typeof getBreedingEventsForFarm>>;
  pregnancyChecks: Awaited<ReturnType<typeof getPregnancyChecksForFarm>>;
  births: Awaited<ReturnType<typeof getBirthsForFarm>>;
  gestationEvents: Awaited<ReturnType<typeof getGestationEventsForFarm>>;
  summary: Awaited<ReturnType<typeof getReproductionSummary>> | null;
};

type PasturesSnapshot = {
  pastures: Awaited<ReturnType<typeof getPasturesForFarm>>;
  rotations: Awaited<ReturnType<typeof getPastureRotationsForFarm>>;
  operationalUnits: Awaited<ReturnType<typeof getOperationalUnitsForFarm>>;
  sectors: Awaited<ReturnType<typeof getPastureSectorsForFarm>>;
  operationalUnitPastureLinks: Awaited<ReturnType<typeof getOperationalUnitPastureLinksForFarm>>;
  fieldActivities: Awaited<ReturnType<typeof getFieldActivitiesForFarm>>;
  grazingOccupations: Awaited<ReturnType<typeof getGrazingOccupationsForFarm>>;
};

type EconomySnapshot = {
  transactions: Awaited<ReturnType<typeof getTransactionsForFarm>>;
  transactionSummary: Awaited<ReturnType<typeof getTransactionSummaryForFarm>> | null;
  animalEconomics: Awaited<ReturnType<typeof getAnimalEconomicsForFarm>>;
  feedMovements: Awaited<ReturnType<typeof getFeedMovementsForFarm>>;
  feedProducts: Awaited<ReturnType<typeof getFeedProductsForFarm>>;
  feedPlans: Awaited<ReturnType<typeof getFeedPlansForFarm>>;
  animalFeedAssignments: Awaited<ReturnType<typeof getAnimalFeedAssignmentsForFarm>>;
  feedPlanLotAssignments: Awaited<ReturnType<typeof getFeedPlanLotAssignmentsForFarm>>;
  animalFeedOverrides: Awaited<ReturnType<typeof getAnimalFeedOverridesForFarm>>;
  animalFeedRecords: Awaited<ReturnType<typeof getAnimalFeedRecordsForFarm>>;
};

export class OfflineSnapshotAccessError extends Error {
  constructor() {
    super('farm_not_accessible');
    this.name = 'OfflineSnapshotAccessError';
  }
}

async function loadSection<T>(loader: () => Promise<T>, fallback: T): Promise<SectionResult<T>> {
  try {
    return { value: await loader(), status: 'fresh' };
  } catch {
    return { value: fallback, status: 'unavailable' };
  }
}

export async function getOfflineFarmSnapshot(
  farmId: string,
  locale: Locale,
): Promise<OfflineFarmSnapshot> {
  const farms = await getCurrentUserFarms();
  const farm = selectSnapshotFarm(farms, farmId);

  if (!farm) {
    throw new OfflineSnapshotAccessError();
  }

  const dairyPromise: Promise<SectionResult<OfflineDairySnapshot>> = farm.farmType === 'dairy_cattle'
    ? loadSection<OfflineDairySnapshot>(async () => {
      const settings = await getFarmProductionSettings(farmId, farm.farmType);
      const [operations, commercial, advanced, processing] = await Promise.all([
        getDairyOperationsSnapshot(farmId),
        getDairyCommercialSnapshot(farmId),
        getDairyAdvancedSnapshot(farmId),
        settings.dairyProcessingEnabled ? getDairyProcessingSnapshot(farmId) : Promise.resolve(null),
      ]);
      const hasDairyData = operations.production.length > 0
        || operations.samples.length > 0
        || operations.lactations.length > 0
        || commercial.deliveries.length > 0
        || commercial.settlements.length > 0
        || advanced.udderHealthEvents.length > 0
        || (processing?.batches.length ?? 0) > 0;
      return {
        status: hasDairyData ? 'available' : 'empty',
        operations: operations as unknown as Record<string, unknown>,
        commercial: commercial as unknown as Record<string, unknown>,
        advanced: advanced as unknown as Record<string, unknown>,
        processing: processing as unknown as Record<string, unknown> | null,
      };
    }, { status: 'unavailable', operations: null, commercial: null, advanced: null, processing: null })
    : Promise.resolve({
      value: { status: 'empty', operations: null, commercial: null, advanced: null, processing: null },
      status: 'fresh',
    });

  const [
    animals,
    lots,
    lotMemberships,
    health,
    reproduction,
    weights,
    documents,
    cuaderno,
    pastures,
    economy,
    calendar,
    alerts,
    dairy,
  ] = await Promise.all([
    loadSection(() => getAnimalsForFarm(farmId), []),
    loadSection(() => getLotsForFarm(farmId), []),
    loadSection(() => getActiveLotMembershipsForFarm(farmId), []),
    loadSection<HealthSnapshot>(
      async () => {
        const [medications, treatments, summary] = await Promise.all([
          getMedicationsForFarm(farmId),
          getTreatmentsForFarm(farmId),
          getHealthSummary(farmId),
        ]);
        return { medications, treatments, summary };
      },
      { medications: [], treatments: [], summary: null },
    ),
    loadSection<ReproductionSnapshot>(
      async () => {
        const [heatDetections, breedingEvents, pregnancyChecks, births, gestationEvents, summary] = await Promise.all([
          getHeatDetectionsForFarm(farmId),
          getBreedingEventsForFarm(farmId),
          getPregnancyChecksForFarm(farmId),
          getBirthsForFarm(farmId),
          getGestationEventsForFarm(farmId),
          getReproductionSummary(farmId),
        ]);
        return { heatDetections, breedingEvents, pregnancyChecks, births, gestationEvents, summary };
      },
      {
        heatDetections: [],
        breedingEvents: [],
        pregnancyChecks: [],
        births: [],
        gestationEvents: [],
        summary: null,
      },
    ),
    loadSection(() => getWeightRecordsForFarm(farmId), []),
    loadSection(() => getDocumentsForFarm(farmId), []),
    loadSection(() => getCuadernoEntriesForFarm(farmId, locale), []),
    loadSection<PasturesSnapshot>(
      async () => {
        const [pastures, rotations, operationalUnits, sectors, operationalUnitPastureLinks, fieldActivities, grazingOccupations] = await Promise.all([
          getPasturesForFarm(farmId),
          getPastureRotationsForFarm(farmId),
          getOperationalUnitsForFarm(farmId),
          getPastureSectorsForFarm(farmId),
          getOperationalUnitPastureLinksForFarm(farmId),
          getFieldActivitiesForFarm(farmId),
          getGrazingOccupationsForFarm(farmId),
        ]);
        return { pastures, rotations, operationalUnits, sectors, operationalUnitPastureLinks, fieldActivities, grazingOccupations };
      },
      {
        pastures: [],
        rotations: [],
        operationalUnits: [],
        sectors: [],
        operationalUnitPastureLinks: [],
        fieldActivities: [],
        grazingOccupations: [],
      },
    ),
    loadSection<EconomySnapshot>(
      async () => {
        const [transactions, transactionSummary, animalEconomics, feedMovements, feedProducts, feedPlans, animalFeedAssignments, feedPlanLotAssignments, animalFeedOverrides, animalFeedRecords] = await Promise.all([
          getTransactionsForFarm(farmId),
          getTransactionSummaryForFarm(farmId),
          getAnimalEconomicsForFarm(farmId),
          getFeedMovementsForFarm(farmId),
          getFeedProductsForFarm(farmId),
          getFeedPlansForFarm(farmId),
          getAnimalFeedAssignmentsForFarm(farmId),
          getFeedPlanLotAssignmentsForFarm(farmId),
          getAnimalFeedOverridesForFarm(farmId),
          getAnimalFeedRecordsForFarm(farmId),
        ]);
        return { transactions, transactionSummary, animalEconomics, feedMovements, feedProducts, feedPlans, animalFeedAssignments, feedPlanLotAssignments, animalFeedOverrides, animalFeedRecords };
      },
      {
        transactions: [],
        transactionSummary: null,
        animalEconomics: [],
        feedMovements: [],
        feedProducts: [],
        feedPlans: [],
        animalFeedAssignments: [],
        feedPlanLotAssignments: [],
        animalFeedOverrides: [],
        animalFeedRecords: [],
      },
    ),
    loadSection(() => getCalendarEventsForFarm(farmId), []),
    loadSection(() => getAlertsForFarm(farmId, false, locale), []),
    dairyPromise,
  ]);

  const snapshot = {
    schemaVersion: OFFLINE_SNAPSHOT_SCHEMA_VERSION,
    farmId,
    capturedAt: new Date().toISOString(),
    locale,
    farm: farm as unknown as OfflineFarmRecord,
    animals: animals.value as unknown as OfflineAnimalRecord[],
    lots: lots.value as unknown as Record<string, unknown>[],
    health: health.value as unknown as OfflineSnapshotSection,
    reproduction: reproduction.value as unknown as OfflineSnapshotSection,
    weights: weights.value as unknown as OfflineWeightRecord[],
    documents: redactOfflineDocuments(documents.value as unknown as Array<Record<string, unknown>>),
    cuaderno: cuaderno.value as unknown as OfflineCuadernoRecord[],
    pastures: pastures.value as unknown as OfflineSnapshotSection,
    economy: economy.value as unknown as OfflineEconomySnapshot,
    calendar: calendar.value,
    lotMemberships: lotMemberships.value as unknown as Record<string, unknown>[],
    alerts: alerts.value as unknown as Record<string, unknown>[],
    dairy: dairy.value,
    sourceStatus: {
      animals: animals.status,
      lots: lots.status,
      lotMemberships: lotMemberships.status,
      health: health.status,
      reproduction: reproduction.status,
      weights: weights.status,
      documents: documents.status,
      cuaderno: cuaderno.status,
      pastures: pastures.status,
      economy: economy.status,
      calendar: calendar.status,
      alerts: alerts.status,
      dairy: dairy.status,
    },
  } satisfies OfflineFarmSnapshot;

  return snapshot;
}
