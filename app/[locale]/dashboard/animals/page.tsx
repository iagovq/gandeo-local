import { notFound, redirect } from 'next/navigation';
import { AnimalsPanel } from '@/components/dashboard/AnimalsPanel';
import { HealthPanel } from '@/components/dashboard/HealthPanel';
import { BreedingPanel } from '@/components/dashboard/BreedingPanel';
import { WeightPanel } from '@/components/dashboard/WeightPanel';
import { AlertsPanel } from '@/components/dashboard/AlertsPanel';
import { DairyOperationsPanel } from '@/components/dashboard/dairy/DairyOperationsPanel';
import { DairyAnalyticsPanel } from '@/components/dashboard/dairy/DairyAnalyticsPanel';
import { ManagementInsightsPanel } from '@/components/dashboard/ManagementInsightsPanel';
import { UdderHealthPanel } from '@/components/dashboard/dairy/UdderHealthPanel';
import { DashboardShell } from '@/components/navigation/DashboardShell';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { getCurrentUserEntitlements } from '@/lib/billing/entitlements';
import {
  buildAnimalSummary,
  getAnimalsForFarm,
  getPrimaryAnimalPhotoUrlsForFarm,
} from '@/lib/domain/animals/animal.service';
import {
  ensureCurrentUserProfile,
  getFarmProductionSettings,
  getCurrentUserFarms,
  selectCurrentUserFarm,
} from '@/lib/domain/farms/farm.service';
import { getActiveLotMembershipsForFarm, getLotsForFarm } from '@/lib/domain/lots/lot.service';
import { getTreatmentsForFarm, getMedicationsForFarm, getHealthSummary, getMedicationTemplates } from '@/lib/domain/health/health.service';
import { getBreedingEventsForFarm, getBirthsForFarm, getHeatDetectionsForFarm, getReproductionSummary } from '@/lib/domain/reproduction/reproduction.service';
import { getGestationEventsForFarm } from '@/lib/domain/reproduction/gestation-event.service';
import { getWeightRecordsForFarm } from '@/lib/domain/weight/weight.service';
import { getAlertsForFarm, getAlertSummary } from '@/lib/domain/alerts/alerts.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getMessages } from '@/lib/i18n/request';
import { createClient } from '@/lib/supabase/server';
import { Suspense } from 'react';
import { DashboardViewEditor, type DashboardViewModuleDescriptor } from '@/components/dashboard/DashboardViewEditor';
import { getDashboardViewModuleIds } from '@/lib/domain/dashboard/dashboard-view.rules';
import { getDashboardViewPreference } from '@/lib/domain/dashboard/dashboard-view.service';
import { getFarmProductCapabilities } from '@/lib/domain/production-profile/production-profile.rules';
import { getDairyOperationsSnapshot } from '@/lib/domain/dairy-core/dairy-core.service';
import { getDairyAdvancedSnapshot } from '@/lib/domain/dairy-analytics/dairy-analytics.service';
import { getManagementOverviewForFarm } from '@/lib/domain/management/management.service';
import { getTodayInputValue } from '@/lib/i18n/date';

function AnimalControlSkeleton() {
  return (
    <div className="h-[430px] w-full animate-pulse rounded-2xl border border-border bg-muted/60" />
  );
}

function OperationCardSkeleton() {
  return <div className="h-[320px] animate-pulse rounded-2xl border border-border bg-muted/60" />;
}

export const dynamic = 'force-dynamic';

type AnimalsPageProps = {
  params: Promise<{
    locale: string;
  }>;
  searchParams: Promise<{
    farm?: string;
    animalMessage?: string;
    animalError?: string;
    healthMessage?: string;
    healthError?: string;
    breedingMessage?: string;
    breedingError?: string;
    weightMessage?: string;
    weightError?: string;
    alertsMessage?: string;
    alertsError?: string;
    editView?: string;
    animalEdit?: string;
    management?: string;
    managementError?: string;
    managementYear?: string;
  }>;
};

export default async function AnimalsPage({
  params,
  searchParams,
}: AnimalsPageProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const locale: Locale = localeParam;
  const query = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims) {
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/animals'))}`);
  }

  const [commercialAccess, , entitlements, farms] = await Promise.all([
    resolveCurrentUserCommercialAccess(),
    ensureCurrentUserProfile(),
    getCurrentUserEntitlements(),
    getCurrentUserFarms(),
  ]);

  if (!commercialAccess.allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/animals'))}&error=subscriptionRequired`);
  }
  const currentFarm = selectCurrentUserFarm(farms, query.farm);

  if (query.farm && farms.length > 0 && !currentFarm) {
    redirect(localizePath(locale, '/dashboard/animals'));
  }

  if (!currentFarm) {
    redirect(localizePath(locale, '/dashboard'));
  }

  const canUseLots = entitlements.features.lots;
  const productionSettings = await getFarmProductionSettings(currentFarm.id, currentFarm.farmType);
  const capabilities = getFarmProductCapabilities({
    farmType: currentFarm.farmType,
    settings: productionSettings,
    entitlements: entitlements.features,
  });
  const animalsPromise = getAnimalsForFarm(currentFarm.id);
  const controlDataPromise = loadAnimalControlData(currentFarm.id, canUseLots, animalsPromise);
  const managementYear = parseManagementYear(query.managementYear);
  const managementDataPromise = canUseLots
    ? getManagementOverviewForFarm(currentFarm.id, managementYear).catch(() => null)
    : Promise.resolve(null);
  const dairyDataPromise = capabilities.milkProduction
    ? Promise.all([animalsPromise, getDairyOperationsSnapshot(currentFarm.id)])
    : null;
  const dairyAdvancedDataPromise = capabilities.udderHealth || capabilities.dairyAnalytics
    ? Promise.all([animalsPromise, getDairyAdvancedSnapshot(currentFarm.id)])
    : null;
  const operationsDataPromise = {
    health: loadHealthData(currentFarm.id, animalsPromise),
    reproduction: loadReproductionData(currentFarm.id, animalsPromise),
    weights: loadWeightData(currentFarm.id, animalsPromise),
    alerts: loadAlertData(currentFarm.id, locale),
  };
  const dashboard = getMessages(locale).dashboard;
  const viewPreference = await getDashboardViewPreference(
    currentFarm.id,
    'animals',
    getDashboardViewModuleIds('animals', entitlements.features, capabilities),
  );
  const moduleLabels = dashboard.viewEditor.modules.animals;
  const viewModules: DashboardViewModuleDescriptor[] = [
    {
      id: 'census',
      name: moduleLabels.census.name,
      description: moduleLabels.census.description,
      className: 'xl:col-span-2',
      content: (
        <Suspense fallback={<AnimalControlSkeleton />}>
          <AnimalControlSection
            dataPromise={controlDataPromise}
            locale={locale}
            farmId={currentFarm.id}
            query={query}
            initialAnimalEdit={query.animalEdit === '1'}
            canUseLots={canUseLots}
            dairyEnabled={capabilities.milkProduction}
          />
        </Suspense>
      ),
    },
    ...(dairyDataPromise ? [{
      id: 'dairy-operations' as const,
      name: moduleLabels['dairy-operations'].name,
      description: moduleLabels['dairy-operations'].description,
      className: 'xl:col-span-2',
      content: (
        <Suspense fallback={<OperationCardSkeleton />}>
          <DairyOperationsSection dataPromise={dairyDataPromise} locale={locale} farmId={currentFarm.id} />
        </Suspense>
      ),
    }] : []),
    {
      id: 'health',
      name: moduleLabels.health.name,
      description: moduleLabels.health.description,
      sectionStart: {
        id: 'animals-operations',
        eyebrow: dashboard.workspace.sections.operations.eyebrow,
        title: dashboard.workspace.sections.operations.title,
        description: dashboard.workspace.sections.operations.description,
        editable: true,
        className: 'xl:col-span-2',
      },
      content: (
        <div id="health" className="flex h-full min-w-0 flex-col scroll-mt-24">
          <Suspense fallback={<OperationCardSkeleton />}>
            <HealthSection dataPromise={operationsDataPromise.health} locale={locale} farmId={currentFarm.id} query={query} />
          </Suspense>
        </div>
      ),
    },
    {
      id: 'reproduction',
      name: moduleLabels.reproduction.name,
      description: moduleLabels.reproduction.description,
      content: (
        <div id="reproduction" className="flex h-full min-w-0 flex-col scroll-mt-24">
          <Suspense fallback={<OperationCardSkeleton />}>
            <ReproductionSection dataPromise={operationsDataPromise.reproduction} locale={locale} farmId={currentFarm.id} query={query} />
          </Suspense>
        </div>
      ),
    },
    ...(capabilities.udderHealth && dairyAdvancedDataPromise ? [{
      id: 'udder-health' as const,
      name: moduleLabels['udder-health'].name,
      description: moduleLabels['udder-health'].description,
      className: 'xl:col-span-2',
      content: (
        <Suspense fallback={<OperationCardSkeleton />}>
          <UdderHealthSection dataPromise={dairyAdvancedDataPromise} locale={locale} farmId={currentFarm.id} />
        </Suspense>
      ),
    }] : []),
    ...(capabilities.dairyAnalytics && dairyAdvancedDataPromise ? [{
      id: 'dairy-analytics' as const,
      name: moduleLabels['dairy-analytics'].name,
      description: moduleLabels['dairy-analytics'].description,
      className: 'xl:col-span-2',
      content: (
        <Suspense fallback={<OperationCardSkeleton />}>
          <DairyAnalyticsSection dataPromise={dairyAdvancedDataPromise} locale={locale} />
        </Suspense>
      ),
    }] : []),
    {
      id: 'weights',
      name: moduleLabels.weights.name,
      description: moduleLabels.weights.description,
      content: (
        <div id="weights" className="flex h-full min-w-0 flex-col scroll-mt-24">
          <Suspense fallback={<OperationCardSkeleton />}>
            <WeightSection dataPromise={operationsDataPromise.weights} locale={locale} farmId={currentFarm.id} query={query} />
          </Suspense>
        </div>
      ),
    },
    {
      id: 'alerts',
      name: moduleLabels.alerts.name,
      description: moduleLabels.alerts.description,
      content: (
        <div id="alerts" className="flex h-full min-w-0 flex-col scroll-mt-24">
          <Suspense fallback={<OperationCardSkeleton />}>
            <AlertSection dataPromise={operationsDataPromise.alerts} locale={locale} farmId={currentFarm.id} query={query} />
          </Suspense>
        </div>
      ),
    },
  ];

  return (
    <DashboardShell
      locale={locale}
      farmId={currentFarm.id}
      userEmail={claims.email ?? 'gandeo'}
      farms={farms}
      viewEditorHref={`${localizePath(locale, '/dashboard/animals')}?farm=${encodeURIComponent(currentFarm.id)}&editView=1`}
    >
      <DashboardPageContainer className="py-6 md:py-8">
        <div className="mb-8 space-y-3 px-2 md:mb-10 md:px-4">
          <p className="text-sm font-semibold text-primary">{dashboard.workspace.sections.animals.eyebrow}</p>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
            {dashboard.workspace.sections.animals.title}
          </h1>
          <p className="max-w-3xl text-sm leading-6 text-muted-foreground">
            {dashboard.workspace.sections.animals.description}
          </p>
        </div>

        <DashboardViewEditor
          key={`animals-${query.editView === '1' ? 'editing' : 'viewing'}`}
          locale={locale}
          farmId={currentFarm.id}
          viewId="animals"
          preferences={viewPreference}
          modules={viewModules}
          labels={dashboard.viewEditor}
          initialEditing={query.editView === '1'}
          gridClassName="grid-cols-1 gap-5 xl:grid-cols-2 xl:items-stretch"
        />
        {canUseLots && (
          <Suspense fallback={<OperationCardSkeleton />}>
            <ManagementSection
              dataPromise={managementDataPromise}
              farmId={currentFarm.id}
              locale={locale}
              query={query}
            />
          </Suspense>
        )}
      </DashboardPageContainer>
    </DashboardShell>
  );
}

type AnimalsQuery = Awaited<AnimalsPageProps['searchParams']>;
type AnimalsPromise = ReturnType<typeof getAnimalsForFarm>;

function parseManagementYear(value: string | undefined) {
  const currentYear = new Date().getUTCFullYear();
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= currentYear - 10 && parsed <= currentYear + 1 ? parsed : currentYear;
}

function loadAnimalControlData(farmId: string, canUseLots: boolean, animalsPromise: AnimalsPromise) {
  return Promise.all([
    animalsPromise,
    getPrimaryAnimalPhotoUrlsForFarm(farmId).catch(() => ({})),
    canUseLots ? getLotsForFarm(farmId) : Promise.resolve([]),
    canUseLots ? getActiveLotMembershipsForFarm(farmId) : Promise.resolve([]),
  ]);
}

function loadHealthData(farmId: string, animalsPromise: AnimalsPromise) {
  return Promise.all([
    animalsPromise,
    getTreatmentsForFarm(farmId).catch(() => []),
    getMedicationsForFarm(farmId).catch(() => []),
    getMedicationTemplates().catch(() => []),
    getHealthSummary(farmId).catch(() => ({ totalTreatments: 0, pendingTreatments: 0, upcomingWithdrawals: 0, totalMedications: 0 })),
  ]);
}

function loadReproductionData(farmId: string, animalsPromise: AnimalsPromise) {
  return Promise.all([
    animalsPromise,
    getBreedingEventsForFarm(farmId).catch(() => []),
    getBirthsForFarm(farmId).catch(() => []),
    getHeatDetectionsForFarm(farmId).catch(() => []),
    getGestationEventsForFarm(farmId).catch(() => []),
    getReproductionSummary(farmId).catch(() => ({ totalBreedingEvents: 0, confirmedPregnancies: 0, pendingBirths: 0, totalBirthsThisYear: 0, upcomingExpectedBirths: 0 })),
  ]);
}

function loadWeightData(farmId: string, animalsPromise: AnimalsPromise) {
  return Promise.all([
    animalsPromise,
    getWeightRecordsForFarm(farmId).catch(() => []),
  ]);
}

function loadAlertData(farmId: string, locale: Locale) {
  return Promise.all([
    getAlertsForFarm(farmId, true, locale).catch(() => []),
    getAlertSummary(farmId).catch(() => ({ totalUnresolved: 0, urgentCount: 0, highCount: 0, mediumCount: 0, lowCount: 0, byCategory: {} })),
  ]);
}

async function ManagementSection({
  dataPromise,
  farmId,
  locale,
  query,
}: {
  dataPromise: Promise<Awaited<ReturnType<typeof getManagementOverviewForFarm>> | null>;
  farmId: string;
  locale: Locale;
  query: AnimalsQuery;
}) {
  const overview = await dataPromise;
  if (!overview) return null;
  return <ManagementInsightsPanel overview={overview} farmId={farmId} locale={locale} today={getTodayInputValue()} status={query.management} error={query.managementError} />;
}

async function AnimalControlSection({
  dataPromise,
  locale,
  farmId,
  query,
  initialAnimalEdit,
  canUseLots,
  dairyEnabled,
}: {
  dataPromise: ReturnType<typeof loadAnimalControlData>;
  locale: Locale;
  farmId: string;
  query: AnimalsQuery;
  initialAnimalEdit: boolean;
  canUseLots: boolean;
  dairyEnabled: boolean;
}) {
  const [animals, animalPrimaryPhotoUrls, lots, lotMemberships] = await dataPromise;
  const labels = getMessages(locale).dashboard.animals;

  return (
    <AnimalsPanel
      locale={locale}
      farmId={farmId}
      animals={animals}
      primaryPhotoUrls={animalPrimaryPhotoUrls}
      lots={lots}
      lotMemberships={lotMemberships}
      summary={buildAnimalSummary(animals)}
      labels={labels}
      message={query.animalMessage}
      error={query.animalError}
      initialAnimalEdit={initialAnimalEdit}
      canUseLots={canUseLots}
      dairyEnabled={dairyEnabled}
    />
  );
}

async function DairyOperationsSection({ dataPromise, locale, farmId }: { dataPromise: Promise<[Awaited<AnimalsPromise>, Awaited<ReturnType<typeof getDairyOperationsSnapshot>>]>; locale: Locale; farmId: string }) {
  const [animals, snapshot] = await dataPromise;
  return <DairyOperationsPanel farmId={farmId} locale={locale} snapshot={snapshot} animals={animals} labels={getMessages(locale).dashboard.dairy} />;
}

type DairyAdvancedDataPromise = Promise<[
  Awaited<AnimalsPromise>,
  Awaited<ReturnType<typeof getDairyAdvancedSnapshot>>,
]>;

async function UdderHealthSection({ dataPromise, locale, farmId }: { dataPromise: DairyAdvancedDataPromise; locale: Locale; farmId: string }) {
  const [animals, snapshot] = await dataPromise;
  return <UdderHealthPanel farmId={farmId} locale={locale} animals={animals} events={snapshot.udderHealthEvents} labels={getMessages(locale).dashboard.dairy} />;
}

async function DairyAnalyticsSection({ dataPromise, locale }: { dataPromise: DairyAdvancedDataPromise; locale: Locale }) {
  const [, snapshot] = await dataPromise;
  return <DairyAnalyticsPanel snapshot={snapshot.analytics} locale={locale} labels={getMessages(locale).dashboard.dairy} />;
}

async function HealthSection({ dataPromise, locale, farmId, query }: { dataPromise: ReturnType<typeof loadHealthData>; locale: Locale; farmId: string; query: AnimalsQuery }) {
  const [animals, treatments, medications, medicationTemplates, summary] = await dataPromise;
  const labels = getMessages(locale).dashboard.healthModule;
  return <HealthPanel locale={locale} farmId={farmId} animals={animals} treatments={treatments} medications={medications} medicationTemplates={medicationTemplates} summary={summary} labels={labels} message={query.healthMessage} error={query.healthError} />;
}

async function ReproductionSection({ dataPromise, locale, farmId, query }: { dataPromise: ReturnType<typeof loadReproductionData>; locale: Locale; farmId: string; query: AnimalsQuery }) {
  const [animals, breedingEvents, births, heatDetections, gestationEvents, summary] = await dataPromise;
  const labels = getMessages(locale).dashboard.breedingModule;
  return <BreedingPanel locale={locale} farmId={farmId} animals={animals} breedingEvents={breedingEvents} births={births} heatDetections={heatDetections} gestationEvents={gestationEvents} summary={summary} labels={labels} message={query.breedingMessage} error={query.breedingError} />;
}

async function WeightSection({ dataPromise, locale, farmId, query }: { dataPromise: ReturnType<typeof loadWeightData>; locale: Locale; farmId: string; query: AnimalsQuery }) {
  const [animals, records] = await dataPromise;
  const labels = getMessages(locale).dashboard.weightModule;
  return <WeightPanel locale={locale} farmId={farmId} animals={animals} records={records} labels={labels} message={query.weightMessage} error={query.weightError} />;
}

async function AlertSection({ dataPromise, locale, farmId, query }: { dataPromise: ReturnType<typeof loadAlertData>; locale: Locale; farmId: string; query: AnimalsQuery }) {
  const [alerts, summary] = await dataPromise;
  const labels = getMessages(locale).dashboard.alertsModule;
  return <AlertsPanel locale={locale} farmId={farmId} alerts={alerts} summary={summary} labels={labels} message={query.alertsMessage} error={query.alertsError} />;
}
