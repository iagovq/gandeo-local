import { createClient } from "@/lib/supabase/server";

import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { MapPin, User } from 'lucide-react';

import BusinessDashboard from '@/components/dashboard/BusinessDashboard';
import { CreateFirstFarmForm } from '@/components/dashboard/CreateFirstFarmForm';
import { DashboardOnboardingWizard } from '@/components/dashboard/DashboardOnboardingWizard';
import { EmptyFarmDashboard } from '@/components/dashboard/EmptyFarmDashboard';
import { GandinoWorkspace } from '@/components/dashboard/GandinoWorkspace';
import { UserAccountMenu } from '@/components/dashboard/UserAccountMenu';
import { DashboardShell } from '@/components/navigation/DashboardShell';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import {
  INTERFACE_MODE_COOKIE,
  resolveDashboardInterfaceMode,
} from '@/lib/domain/dashboard/interface-mode';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { getCurrentUserEntitlements } from '@/lib/billing/entitlements';
import { getCurrentUser } from '@/lib/auth/current-user';
import { isAuthSessionError } from '@/lib/auth/session-errors';
import { getCalendarEventsForFarm } from '@/lib/domain/calendar/calendar.service';
import {
  ensureCurrentUserProfile,
  getFarmProductionSettings,
  getCurrentUserFarms,
  selectCurrentUserFarm,
} from '@/lib/domain/farms/farm.service';
import { getHealthSummary } from '@/lib/domain/health/health.service';
import { getReproductionSummary } from '@/lib/domain/reproduction/reproduction.service';
import { getWeightTrends } from '@/lib/domain/weight/weight.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getMessages } from '@/lib/i18n/request';
import {
  getDashboardKPIs,
  getMonthlyEconomicData,
  getAnimalDistributionBreakdown,
  getDocumentsByType,
  getTransactionsByCategory,
  getRecentActivity,
  getDashboardAlerts,
} from '@/lib/domain/dashboard/dashboard.service';
import { getDashboardViewModuleIds } from '@/lib/domain/dashboard/dashboard-view.rules';
import { getDashboardViewPreference } from '@/lib/domain/dashboard/dashboard-view.service';
import { Suspense } from 'react';
import { getFarmProductCapabilities } from '@/lib/domain/production-profile/production-profile.rules';
import { getDairyOperationsSnapshot } from '@/lib/domain/dairy-core/dairy-core.service';

function DashboardSkeleton() {
  return (
    <DashboardPageContainer className="animate-pulse py-6 md:py-8">
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-muted/60" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="h-[280px] rounded-2xl bg-muted/60" />
          <div className="h-[280px] rounded-2xl bg-muted/60" />
        </div>
      </div>
    </DashboardPageContainer>
  );
}

function farmScopedHref(locale: Locale, farmId: string, path: string, hash = '') {
  return `${localizePath(locale, path)}?farm=${encodeURIComponent(farmId)}${hash}`;
}

function redirectToLogin(locale: Locale): never {
  redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard'))}`);
}

export const dynamic = 'force-dynamic';

type DashboardPageProps = {
  params: Promise<{
    locale: string;
  }>;
  searchParams: Promise<{
    error?: string;
    farm?: string;
    memberMessage?: string;
    memberError?: string;
    billingError?: string;
    editView?: string;
    mode?: string;
  }>;
};

export default async function DashboardPage({
  params,
  searchParams,
}: DashboardPageProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const locale: Locale = localeParam;
  const messages = getMessages(locale);
  const dashboard = messages.dashboard;
  const query = await searchParams;
  const supabase = await createClient();

  let user: Awaited<ReturnType<typeof getCurrentUser>>;
  try {
    user = await getCurrentUser();
  } catch (error) {
    if (isAuthSessionError(error)) {
      redirectToLogin(locale);
    }

    throw error;
  }

  if (!user) {
    redirectToLogin(locale);
  }

  let commercialAccess: Awaited<ReturnType<typeof resolveCurrentUserCommercialAccess>>;
  let farms: Awaited<ReturnType<typeof getCurrentUserFarms>>;
  try {
    [commercialAccess, , farms] = await Promise.all([
      resolveCurrentUserCommercialAccess(),
      ensureCurrentUserProfile(),
      getCurrentUserFarms(),
    ]);
  } catch (error) {
    if (isAuthSessionError(error)) {
      redirectToLogin(locale);
    }

    throw error;
  }

  if (!commercialAccess.allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard'))}&error=subscriptionRequired`);
  }
  const requestedFarmId = String(query.farm ?? '').trim();
  const currentFarm = selectCurrentUserFarm(farms, requestedFarmId);

  if (requestedFarmId && farms.length > 0 && !currentFarm) {
    redirect(localizePath(locale, '/dashboard'));
  }

  const userEmail = user.email ?? 'gandeo';

  if (!currentFarm) {
    return (
      <DashboardShell locale={locale} farmId={undefined} userEmail={userEmail} hideNav>
        <DashboardPageContainer as="div" className="py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-5 w-5"
                >
                  <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
                  <path d="M12 12v9" />
                  <path d="m8 17 4 4 4-4" />
                </svg>
              </div>
              <span className="text-xl font-bold tracking-tight">Gandeo</span>
            </div>
            <UserAccountMenu
              locale={locale}
              email={userEmail}
              path="/dashboard"
              labels={{
                account: dashboard.account,
                language: messages.language,
                theme: messages.theme,
                offlineStorage: messages.offlineStorage,
                signOut: dashboard.signOut,
              }}
            />
          </div>
          <div className="mx-auto mt-10 w-full max-w-md pb-10 sm:mt-14">
            <h1 className="text-2xl font-bold text-foreground">
              {locale === 'gl' ? 'Benvido a Gandeo' : 'Bienvenido a Gandeo'}
            </h1>
            <p className="mt-2 text-muted-foreground">
              {locale === 'gl'
                ? 'Para comezar, crea a túa primeira granxa. Isto servirá como espazo de traballo principal.'
                : 'Para empezar, crea tu primera granja. Esto servirá como espacio de trabajo principal.'}
            </p>
            <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-sm">
              <CreateFirstFarmForm
                locale={locale}
                dashboard={dashboard}
              />
            </div>
          </div>
        </DashboardPageContainer>
      </DashboardShell>
    );
  }

  const cookieStore = await cookies();
  const resolvedMode = query.editView === '1'
    ? 'advanced'
    : resolveDashboardInterfaceMode({
        queryMode: query.mode,
        cookieMode: cookieStore.get(INTERFACE_MODE_COOKIE)?.value,
      });

  if (resolvedMode === 'assistant') {
    const farmLocation = [currentFarm.province, currentFarm.municipality].filter(Boolean).join(' · ') || undefined;
    return (
      <DashboardShell
        locale={locale}
        farmId={currentFarm.id}
        userEmail={userEmail}
        farms={farms}
        topNavOnly
        hideFloatingAssistant
        interfaceMode="assistant"
      >
        <GandinoWorkspace
          farmId={currentFarm.id}
          farmName={currentFarm.name}
          farmType={currentFarm.farmType}
          farmLocation={farmLocation}
          locale={locale}
          labels={messages.gandeoBot}
        />
      </DashboardShell>
    );
  }

  return (
    <DashboardShell
      locale={locale}
      farmId={currentFarm.id}
      userEmail={userEmail}
      farms={farms}
      interfaceMode="advanced"
      viewEditorHref={`${farmScopedHref(locale, currentFarm.id, '/dashboard')}&editView=1`}
    >
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent currentFarm={currentFarm} locale={locale} query={query} />
      </Suspense>
    </DashboardShell>
  );
}

async function DashboardContent({
  currentFarm,
  locale,
  query,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  currentFarm: any;
  locale: Locale;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  query: any;
}) {
  const [
    healthSummary,
    reproductionSummary,
    weightTrends,
    dashboardKPIs,
    monthlyData,
    animalDistributionBreakdown,
    documentsByType,
    transactionsByCategory,
    recentActivity,
    dashboardAlerts,
    calendarResult,
    entitlements,
    productionSettings,
  ] = await Promise.all([
    getHealthSummary(currentFarm.id).catch(() => ({ totalTreatments: 0, pendingTreatments: 0, upcomingWithdrawals: 0, totalMedications: 0 })),
    getReproductionSummary(currentFarm.id).catch(() => ({ totalBreedingEvents: 0, confirmedPregnancies: 0, pendingBirths: 0, totalBirthsThisYear: 0, upcomingExpectedBirths: 0 })),
    getWeightTrends(currentFarm.id).catch(() => []),
    getDashboardKPIs(currentFarm.id),
    getMonthlyEconomicData(currentFarm.id, locale),
    getAnimalDistributionBreakdown(currentFarm.id, locale),
    getDocumentsByType(currentFarm.id, locale),
    getTransactionsByCategory(currentFarm.id, locale).catch(() => []),
    getRecentActivity(currentFarm.id, locale).catch(() => []),
    getDashboardAlerts(currentFarm.id, locale).catch(() => []),
    getCalendarEventsForFarm(currentFarm.id)
      .then((events) => ({ events, unavailable: false }))
      .catch(() => ({ events: [], unavailable: true })),
    getCurrentUserEntitlements(),
    getFarmProductionSettings(currentFarm.id, currentFarm.farmType),
  ]);

  const capabilities = getFarmProductCapabilities({
    farmType: currentFarm.farmType,
    settings: productionSettings,
    entitlements: entitlements.features,
  });
  const [dairySnapshot, viewPreference] = await Promise.all([
    capabilities.milkProduction
      ? getDairyOperationsSnapshot(currentFarm.id).catch(() => null)
      : Promise.resolve(null),
    getDashboardViewPreference(
      currentFarm.id,
      'overview',
      getDashboardViewModuleIds('overview', entitlements.features, capabilities),
    ),
  ]);

  const messages = getMessages(locale);
  const dashboard = messages.dashboard;
  const workspace = dashboard.workspace;
  const animalsHref = farmScopedHref(locale, currentFarm.id, '/dashboard/animals');
  const documentsHref = farmScopedHref(locale, currentFarm.id, '/dashboard/tools', '#documents');
  const economyHref = farmScopedHref(locale, currentFarm.id, '/dashboard/economy');

  const hasAnyData =
    dashboardKPIs.totalDocuments > 0 ||
    weightTrends.length > 0 ||
    dashboardKPIs.totalAnimals > 0 ||
    dashboardKPIs.totalLots > 0 ||
    calendarResult.events.length > 0;

  if (!hasAnyData && !capabilities.milkProduction) {
    return (
      <DashboardPageContainer className="py-6 md:py-8">
        <EmptyFarmDashboard
          labels={messages.onboarding.emptyState}
          animalsHref={animalsHref}
          documentsHref={documentsHref}
          economyHref={economyHref}
          locale={locale}
          farmId={currentFarm.id}
          animalLabels={dashboard.animals}
        />
        <DashboardOnboardingWizard
          labels={messages.onboarding}
          storageKey={`gandeo-dashboard-tour-v1-${currentFarm.id}`}
        />
      </DashboardPageContainer>
    );
  }

  return (
    <DashboardPageContainer className="py-6 md:py-8">
      {query.billingError ? (
        <p className="mb-5 rounded-2xl border border-warning/35 bg-warning-muted px-4 py-3 text-sm font-medium text-warning">
          {
            {
              animalProfitUnavailable: locale === 'gl'
                ? 'A rendibilidade por animal está dispoñible nos plans Intermedio e Premium.'
                : 'La rentabilidad por animal está disponible en los planes Intermedio y Premium.',
              documentZipUnavailable: locale === 'gl'
                ? 'A exportación ZIP de documentos está dispoñible nos plans Intermedio e Premium.'
                : 'La exportación ZIP de documentos está disponible en los planes Intermedio y Premium.',
              pasturesUnavailable: locale === 'gl'
                ? 'A xestión de pastos está dispoñible nos plans Intermedio e Premium.'
                : 'La gestión de pastos está disponible en los planes Intermedio y Premium.',
            }[query.billingError as string] ?? (
              locale === 'gl'
                ? 'Esta función non está dispoñible no plan actual.'
                : 'Esta función no está disponible en el plan actual.'
            )
          }
        </p>
      ) : null}

      <div className="mb-7 flex flex-wrap items-center gap-x-6 gap-y-3 px-2 md:mb-8 md:px-4">
        <h1 className="min-w-0 max-w-full break-words text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
          {currentFarm.name}
        </h1>
        <div className="flex max-w-full flex-wrap items-center gap-3 text-sm">
          <span className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-border bg-card/50 px-3 py-1.5 font-medium text-muted-foreground shadow-sm backdrop-blur-sm">
            <MapPin className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
            <span className="min-w-0 break-words">{[currentFarm.province, currentFarm.municipality].filter(Boolean).join(' · ') || dashboard.farmCard.locationFallback}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/5 px-3 py-1.5 font-medium text-primary shadow-sm backdrop-blur-sm">
            <User className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
            {dashboard.farmCard.role}: {dashboard.roles[currentFarm.role as keyof typeof dashboard.roles]}
          </span>
        </div>
      </div>

      <div className="space-y-10 mt-6">
        <section>
          <div className="mb-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">
              {workspace.sections.overview.eyebrow}
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground md:text-2xl">
              {workspace.sections.overview.title}
            </h2>
          </div>
          
          <div className="mt-8">
            <BusinessDashboard
              locale={locale}
              farmId={currentFarm.id}
              kpis={dashboardKPIs}
              monthlyData={monthlyData}
              animalDistribution={animalDistributionBreakdown.sex}
              animalBreedDistribution={animalDistributionBreakdown.breed}
              documentsByType={documentsByType}
              transactionsByCategory={transactionsByCategory}
              recentActivity={recentActivity}
              alerts={dashboardAlerts}
              calendarEvents={calendarResult.events}
              calendarUnavailable={calendarResult.unavailable}
              calendarPreviewLabels={{
                ...dashboard.calendar.preview,
                eventLabels: dashboard.calendar.eventLabels,
              }}
              healthSummary={healthSummary}
              reproductionSummary={reproductionSummary}
              weightTrends={weightTrends}
              animalProfitHref={entitlements.features.animal_profit ? farmScopedHref(locale, currentFarm.id, '/dashboard/animal-profit') : null}
              animalProfitLabel={dashboard.animalProfit.cardTitle}
              animalProfitSubtitle={dashboard.animalProfit.cardSubtitle}
              viewPreference={viewPreference}
              viewEditorLabels={dashboard.viewEditor}
                  initialEditing={query.editView === '1'}
                  dairySnapshot={dairySnapshot}
                  dairyLabels={dashboard.dairy}
              overviewLinks={{
                animals: animalsHref,
                economy: economyHref,
                documents: documentsHref,
                lots: farmScopedHref(locale, currentFarm.id, '/dashboard/pastures'),
                health: farmScopedHref(locale, currentFarm.id, '/dashboard/animals', '#health'),
                reproduction: farmScopedHref(locale, currentFarm.id, '/dashboard/animals', '#reproduction'),
                weights: farmScopedHref(locale, currentFarm.id, '/dashboard/animals', '#weights'),
              }}
            />
          </div>
        </section>
      </div>
      {!hasAnyData ? (
        <DashboardOnboardingWizard
          labels={messages.onboarding}
          storageKey={`gandeo-dashboard-tour-v1-${currentFarm.id}`}
        />
      ) : null}
    </DashboardPageContainer>
  );
}
