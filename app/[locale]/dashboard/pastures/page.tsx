import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { Clock3, Grid2X2, MapPinned, Ruler, Sprout, Wheat } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PastureActionGrid } from '@/components/dashboard/PastureActionGrid';
import { PastureOverviewMap } from '@/components/dashboard/PastureOverviewMap';
import { PastureRestSettingsDialog } from '@/components/dashboard/PastureRestSettingsDialog';
import { WeatherLocationDialog } from '@/components/dashboard/WeatherLocationDialog';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { DashboardShell } from '@/components/navigation/DashboardShell';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { assertCurrentUserFeature } from '@/lib/billing/entitlements';
import { ensureCurrentUserProfile, getCurrentUserFarms, selectCurrentUserFarm } from '@/lib/domain/farms/farm.service';
import { getFarmCapabilities } from '@/lib/domain/farms/farm-permissions';
import { getLotsForFarm } from '@/lib/domain/lots/lot.service';
import { getPasturesForFarm } from '@/lib/domain/pastures/pasture.service';
import { getPastureZonesForFarm } from '@/lib/domain/pastures/pasture-zone.service';
import { getPastureRestSettingsForFarm } from '@/lib/domain/pastures/pasture-rest-settings.service';
import { pastureMapPosition } from '@/lib/domain/pastures/pasture-map';
import { buildPastureRestTracker } from '@/lib/domain/pastures/pasture-dashboard-summary';
import { getGrazingOccupationsForFarm, getOperationalUnitsForFarm, getPastureSectorsForFarm } from '@/lib/domain/operations/operations.service';
import type { Locale } from '@/lib/i18n/config';
import { getIntlLocale } from '@/lib/i18n/intl';
import { getMessages } from '@/lib/i18n/request';
import { localizePath } from '@/lib/i18n/navigation';
import { resolveDashboardReturnHref } from '@/lib/navigation/dashboard-return';
import { createClient } from '@/lib/supabase/server';
import { getWeatherLocationPreferenceForFarm, getWeatherSummaryForFarm } from '@/lib/domain/weather/weather.service';
import type { WeatherLocationPreference, WeatherSummary } from '@/lib/domain/weather/weather.types';
import { getWeatherLocationSuggestions } from '@/lib/domain/weather/weather-location-suggestions';
import { getCuadernoEntriesForFarm } from '@/lib/domain/cuaderno/cuaderno.service';
import type { CuadernoEntry } from '@/lib/domain/cuaderno/cuaderno-entries';
import { getFieldEvidenceCandidatesForFarm } from '@/lib/domain/evidence/evidence.service';

export const dynamic = 'force-dynamic';

type PasturesPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ farm?: string; pastureMessage?: string; pastureError?: string; returnTo?: string }>;
};

export default async function PasturesPage({ params, searchParams }: PasturesPageProps) {
  const { locale: localeParam } = await params;
  if (!isLocale(localeParam)) notFound();

  const locale: Locale = localeParam;
  const messages = getMessages(locale);
  const labels = messages.dashboard.pastures;
  const query = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const path = localizePath(locale, '/dashboard/pastures');

  if (!claims) redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(path)}`);
  const [commercialAccess, , farms] = await Promise.all([
    resolveCurrentUserCommercialAccess(),
    ensureCurrentUserProfile(),
    getCurrentUserFarms(),
  ]);

  if (!commercialAccess.allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(path)}&error=subscriptionRequired`);
  }

  const currentFarm = selectCurrentUserFarm(farms, query.farm);
  if (query.farm && farms.length > 0 && !currentFarm) redirect(localizePath(locale, '/dashboard/pastures'));
  if (!currentFarm) redirect(localizePath(locale, '/dashboard'));

  const farmCapabilities = getFarmCapabilities(currentFarm.role);
  try {
    await assertCurrentUserFeature('pastures');
  } catch {
    redirect(`${localizePath(locale, '/dashboard')}?farm=${encodeURIComponent(currentFarm.id)}&billingError=pasturesUnavailable`);
  }

  const farmQuery = `?farm=${encodeURIComponent(currentFarm.id)}`;
  const dashboardPath = `${localizePath(locale, '/dashboard')}${farmQuery}`;
  const returnHref = resolveDashboardReturnHref(query.returnTo, locale, dashboardPath);

  return (
    <DashboardShell locale={locale} farmId={currentFarm.id} userEmail={claims.email ?? 'gandeo'} farms={farms} backHref={returnHref} backLabel={labels.back}>
      <Suspense fallback={<PasturesSkeleton />}>
        <PasturesContent
          locale={locale}
          currentFarm={currentFarm}
          farmCapabilities={farmCapabilities}
          labels={labels}
          query={query}
        />
      </Suspense>
    </DashboardShell>
  );
}

function PasturesSkeleton() {
  return (
    <DashboardPageContainer className="animate-pulse py-6 md:py-8">
      <div className="mb-7 h-44 rounded-[2rem] bg-muted/60" />
      <div className="h-[28rem] rounded-[2rem] bg-muted/60" />
    </DashboardPageContainer>
  );
}

async function PasturesContent({
  locale,
  currentFarm,
  farmCapabilities,
  labels,
  query,
}: {
  locale: Locale;
  currentFarm: NonNullable<ReturnType<typeof selectCurrentUserFarm>>;
  farmCapabilities: ReturnType<typeof getFarmCapabilities>;
  labels: ReturnType<typeof getMessages>['dashboard']['pastures'];
  query: { farm?: string; pastureMessage?: string; pastureError?: string; returnTo?: string };
}) {
  const canEditFarmData = farmCapabilities.canEditFarmData;

  const [pastures, lots, operationalUnits, sectors, grazingOccupations, weather, weatherLocation, zones, pastureRestSettings, cuadernoEntries, evidenceDocuments] = await Promise.all([
    fallbackOnReadError(getPasturesForFarm(currentFarm.id), []),
    fallbackOnReadError(getLotsForFarm(currentFarm.id), []),
    fallbackOnReadError(getOperationalUnitsForFarm(currentFarm.id), []),
    fallbackOnReadError(getPastureSectorsForFarm(currentFarm.id), []),
    fallbackOnReadError(getGrazingOccupationsForFarm(currentFarm.id), []),
    getWeatherSummaryForFarm(currentFarm.id).catch((): WeatherSummary => ({ status: 'unavailable', sourceKind: null, sourceName: null, stationCode: null, distanceKm: null, fetchedAt: null, latest: null, precipitation7dMm: null, precipitation30dMm: null, message: 'weather_unavailable' })),
    getWeatherLocationPreferenceForFarm(currentFarm.id).catch((): WeatherLocationPreference | null => null),
    getPastureZonesForFarm(currentFarm.id).catch(() => []),
    getPastureRestSettingsForFarm(currentFarm.id).catch(() => ({ farmId: currentFarm.id, targetDays: 35 })),
    fallbackOnReadError(getCuadernoEntriesForFarm(currentFarm.id, locale, { limit: 80 }), []),
    fallbackOnReadError(getFieldEvidenceCandidatesForFarm(currentFarm.id), []),
  ]);

  const message = query.pastureMessage ? labels.messages[query.pastureMessage as keyof typeof labels.messages] : null;
  const error = query.pastureError ? labels.errors[query.pastureError as keyof typeof labels.errors] ?? labels.errors.saveError : null;
  const mappedPastures = pastures.filter((pasture) => pastureMapPosition(pasture));
  const featuredCoordinates = mappedPastures[0] ? pastureMapPosition(mappedPastures[0]) : null;
  const totalArea = pastures.reduce((sum, pasture) => sum + (Number(pasture.areaHectares) || 0), 0);
  const grazingCount = pastures.filter((pasture) => pasture.currentLotId || pasture.pastureStatus === 'grazing').length;
  const restingCount = pastures.filter((pasture) => pasture.pastureStatus === 'resting').length;
  const weatherLocationSuggestions = getWeatherLocationSuggestions({
    farm: currentFarm,
    pastures,
    currentLocation: weatherLocation,
  });
  const restStatuses = buildPastureRestTracker({ pastures, grazingOccupations, restTargetDays: pastureRestSettings.targetDays });
  const activitiesByPasture: Record<string, CuadernoEntry[]> = {};
  for (const entry of cuadernoEntries) {
    if (!entry.pastureId) continue;
    activitiesByPasture[entry.pastureId] = [...(activitiesByPasture[entry.pastureId] ?? []), entry];
  }

  return (
      <DashboardPageContainer className="py-6 md:py-8">
        <section data-pasture-summary className="mb-7 overflow-hidden rounded-[2rem] border border-border bg-card shadow-sm">
          <div className="flex flex-col gap-5 px-5 py-6 sm:px-7 sm:py-7 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/15 sm:h-14 sm:w-14">
                <MapPinned className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h1 className="text-3xl font-extrabold tracking-tight text-foreground md:text-4xl">{labels.title}</h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{labels.description}</p>
              </div>
            </div>
          </div>
          <div className="grid gap-px border-t border-border bg-border/70 sm:grid-cols-3 lg:grid-cols-6">
            <Kpi icon={Grid2X2} label={labels.kpis.total} value={pastures.length} />
            <Kpi icon={Ruler} label={labels.kpis.totalArea} value={new Intl.NumberFormat(getIntlLocale(locale), { maximumFractionDigits: 2 }).format(totalArea)} featured />
            <Kpi icon={MapPinned} label={labels.kpis.mapped} value={mappedPastures.length} />
            <Kpi icon={Wheat} label={labels.kpis.grazing} value={grazingCount} />
            <Kpi icon={Clock3} label={labels.kpis.resting} value={restingCount} />
            <Kpi icon={Sprout} label={labels.kpis.zones} value={zones.length} />
          </div>
        </section>

        {message ? <p className="mb-5 rounded-2xl border border-accent/30 bg-success-muted px-4 py-3 text-sm font-medium text-primary">{message}</p> : null}
        {error ? <p className="mb-5 rounded-2xl border border-danger/30 bg-danger-muted px-4 py-3 text-sm font-medium text-danger">{error}</p> : null}

        {canEditFarmData ? <PastureActionGrid locale={locale} farmId={currentFarm.id} labels={labels} pastures={pastures} lots={lots} operationalUnits={operationalUnits} sectors={sectors} featuredCoordinates={featuredCoordinates} evidenceDocuments={evidenceDocuments} /> : null}

        <section data-pasture-workspace="overview" className="grid min-w-0">
          <section data-pasture-workspace="map" className="overflow-hidden rounded-[2rem] border border-border bg-card p-2 shadow-sm sm:p-3" aria-labelledby="pasture-map-title">
            <div className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:py-4">
              <div className="min-w-0"><h2 id="pasture-map-title" className="text-xl font-bold text-foreground sm:text-2xl">{labels.mapTitle}</h2><p className="mt-1 text-sm text-muted-foreground">{labels.mapDescription}</p></div>
              <div className="flex flex-wrap gap-2">
                {canEditFarmData && weatherLocationSuggestions.length > 0 ? <WeatherLocationDialog locale={locale} farmId={currentFarm.id} labels={labels} currentLocation={weatherLocation} suggestions={weatherLocationSuggestions} /> : null}
                <PastureRestSettingsDialog locale={locale} farmId={currentFarm.id} labels={labels} currentTargetDays={pastureRestSettings.targetDays} canEdit={canEditFarmData} />
              </div>
            </div>
            <PastureOverviewMap farmId={currentFarm.id} pastures={pastures} labels={labels} locale={locale} zones={zones} grazingOccupations={grazingOccupations} restStatuses={restStatuses} restTargetDays={pastureRestSettings.targetDays} weather={weather} activitiesByPasture={activitiesByPasture} canEdit={canEditFarmData} canDelete={farmCapabilities.canDeleteFarmData} />
          </section>
        </section>
      </DashboardPageContainer>
  );
}

function isLocale(value: string): value is Locale { return value === 'es' || value === 'gl'; }

function fallbackOnReadError<T>(read: Promise<T>, fallback: T) {
  return read.catch(() => fallback);
}

function Kpi({ icon: Icon, label, value, featured = false }: { icon: LucideIcon; label: string; value: string | number; featured?: boolean }) {
  return (
    <div className={`group flex min-w-0 items-center gap-3 px-4 py-4 transition-colors hover:bg-primary/[0.06] sm:px-3 lg:px-4 ${featured ? 'bg-primary/[0.045]' : 'bg-background/90'}`}>
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${featured ? 'bg-primary text-primary-foreground' : 'bg-muted text-primary'} transition-transform duration-200 group-hover:scale-105`}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <strong className="gandeo-numeric block text-2xl font-extrabold leading-none tracking-tight text-foreground">{value}</strong>
        <span className="mt-1 block truncate text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{label}</span>
      </span>
    </div>
  );
}
