import { notFound, redirect } from 'next/navigation';

import { CuadernoTaskList } from '@/components/dashboard/CuadernoTaskList';
import { CuadernoWorkspace } from '@/components/dashboard/CuadernoWorkspace';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { DashboardShell } from '@/components/navigation/DashboardShell';
import { getCurrentUser } from '@/lib/auth/current-user';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { getCurrentUserEntitlements } from '@/lib/billing/entitlements';
import { getCuadernoEntriesForFarm } from '@/lib/domain/cuaderno/cuaderno.service';
import { getFieldEvidenceCandidatesForFarm } from '@/lib/domain/evidence/evidence.service';
import { ensureCurrentUserProfile, getCurrentUserFarms, selectCurrentUserFarm } from '@/lib/domain/farms/farm.service';
import { getFarmCapabilities } from '@/lib/domain/farms/farm-permissions';
import { getLotsForFarm } from '@/lib/domain/lots/lot.service';
import { getOperationalUnitsForFarm, getPastureSectorsForFarm } from '@/lib/domain/operations/operations.service';
import { getPasturesForFarm } from '@/lib/domain/pastures/pasture.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { getMessages } from '@/lib/i18n/request';
import { localizePath } from '@/lib/i18n/navigation';
import { resolveDashboardReturnHref } from '@/lib/navigation/dashboard-return';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type CuadernoPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ farm?: string; returnTo?: string }>;
};

export default async function CuadernoPage({ params, searchParams }: CuadernoPageProps) {
  const { locale: localeParam } = await params;
  if (!isLocale(localeParam)) notFound();

  const locale: Locale = localeParam;
  const messages = getMessages(locale);
  const dashboard = messages.dashboard;
  const labels = dashboard.cuaderno;
  const query = await searchParams;
  const path = localizePath(locale, '/dashboard/cuaderno');
  const [supabase, user] = await Promise.all([
    createClient(),
    getCurrentUser(),
  ]);

  if (!user) redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(path)}`);

  const [commercialAccess, , entitlements, farms] = await Promise.all([
    resolveCurrentUserCommercialAccess(),
    ensureCurrentUserProfile(),
    getCurrentUserEntitlements(),
    getCurrentUserFarms(),
  ]);

  if (!commercialAccess.allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(path)}&error=subscriptionRequired`);
  }
  const currentFarm = selectCurrentUserFarm(farms, query.farm);

  if (query.farm && farms.length > 0 && !currentFarm) redirect(localizePath(locale, '/dashboard/cuaderno'));
  if (!currentFarm) redirect(localizePath(locale, '/dashboard'));

  const capabilities = getFarmCapabilities(currentFarm.role);
  const canUseFieldActivity = entitlements.features.pastures;
  const toolsHref = `${localizePath(locale, '/dashboard/tools')}?farm=${encodeURIComponent(currentFarm.id)}#cuaderno`;
  const returnHref = resolveDashboardReturnHref(query.returnTo, locale, toolsHref);

  const [entries, pastures, lots, operationalUnits, sectors, evidenceDocuments] = await Promise.all([
    getCuadernoEntriesForFarm(currentFarm.id, locale, { limit: 120 }).catch(() => []),
    canUseFieldActivity ? getPasturesForFarm(currentFarm.id).catch(() => []) : Promise.resolve([]),
    canUseFieldActivity ? getLotsForFarm(currentFarm.id).catch(() => []) : Promise.resolve([]),
    canUseFieldActivity ? getOperationalUnitsForFarm(currentFarm.id).catch(() => []) : Promise.resolve([]),
    canUseFieldActivity ? getPastureSectorsForFarm(currentFarm.id).catch(() => []) : Promise.resolve([]),
    canUseFieldActivity ? getFieldEvidenceCandidatesForFarm(currentFarm.id).catch(() => []) : Promise.resolve([]),
  ]);

  return (
    <DashboardShell locale={locale} farmId={currentFarm.id} userEmail={user.email ?? 'gandeo'} farms={farms} backHref={returnHref} backLabel={labels.back}>
      <DashboardPageContainer className="py-6 md:py-8">
        <section className="mb-6 overflow-hidden rounded-[1.75rem] border border-border bg-card p-5 shadow-sm md:rounded-[2rem] md:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 max-w-3xl">
              <p className="text-sm font-semibold text-primary">{labels.eyebrow}</p>
              <h1 className="mt-4 text-3xl font-bold tracking-tight md:text-4xl">{labels.title}</h1>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{labels.description}</p>
            </div>
            <div className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-primary">
              <strong className="block text-xl font-extrabold">{entries.length}</strong>
              <span className="mt-1 block text-xs font-bold uppercase tracking-[0.1em]">{labels.entryCount}</span>
            </div>
          </div>
          {!capabilities.canEditFarmData ? <p className="mt-5 rounded-2xl border border-border bg-background px-4 py-3 text-sm leading-6 text-muted-foreground">{labels.readOnly}</p> : null}
          {canUseFieldActivity && operationalUnits.length === 0 ? <p className="mt-5 rounded-2xl border border-dashed border-border bg-background px-4 py-3 text-sm leading-6 text-muted-foreground">{labels.activityUnavailable}</p> : null}
        </section>

        <CuadernoTaskList entries={entries} labels={dashboard.pastures} locale={locale} canEdit={capabilities.canEditFarmData} source="field_task" />

        <CuadernoWorkspace
          locale={locale}
          farmId={currentFarm.id}
          entries={entries}
          labels={labels}
          pastureLabels={dashboard.pastures}
          canRegisterActivity={canUseFieldActivity && capabilities.canEditFarmData && operationalUnits.length > 0}
          operationalUnits={operationalUnits}
          sectors={sectors}
          lots={lots}
          evidenceDocuments={evidenceDocuments}
          pastures={pastures}
        />
      </DashboardPageContainer>
    </DashboardShell>
  );
}
