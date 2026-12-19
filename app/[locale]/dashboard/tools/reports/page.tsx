import Link from 'next/link';
import { getSavedOperationalReports, getOperationalReportRuns, getOperationalReportSnapshot } from '@/lib/domain/reports/saved-report.service';
import { notFound, redirect } from 'next/navigation';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { DashboardShell } from '@/components/navigation/DashboardShell';
import { OperationalReportsBuilder } from '@/components/dashboard/OperationalReportsBuilder';
import { getCurrentUser } from '@/lib/auth/current-user';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { getCurrentUserEntitlements } from '@/lib/billing/entitlements';
import { ensureCurrentUserProfile, getCurrentUserFarms, selectCurrentUserFarm } from '@/lib/domain/farms/farm.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { getMessages } from '@/lib/i18n/request';
import { localizePath } from '@/lib/i18n/navigation';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type OperationalReportsPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ farm?: string; preset?: string; snapshot?: string }>;
};

export default async function OperationalReportsPage({ params, searchParams }: OperationalReportsPageProps) {
  const { locale: localeParam } = await params;
  if (!isLocale(localeParam)) notFound();
  const locale: Locale = localeParam;
  const labels = getMessages(locale).dashboard.operationalReports;
  const query = await searchParams;
  const route = localizePath(locale, '/dashboard/tools/reports');
  const toolsHref = `${localizePath(locale, '/dashboard/tools')}?farm=${encodeURIComponent(query.farm ?? '')}`;
  const [supabase, user] = await Promise.all([
    createClient(),
    getCurrentUser(),
  ]);

  if (!user) redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(route)}`);

  const [commercialAccess, , entitlements, farms] = await Promise.all([
    resolveCurrentUserCommercialAccess(),
    ensureCurrentUserProfile(),
    getCurrentUserEntitlements(),
    getCurrentUserFarms(),
  ]);

  if (!commercialAccess.allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(route)}&error=subscriptionRequired`);
  }
  const currentFarm = selectCurrentUserFarm(farms, query.farm);
  if (query.farm && farms.length > 0 && !currentFarm) redirect(localizePath(locale, '/dashboard/tools'));
  if (!currentFarm) redirect(localizePath(locale, '/dashboard'));

  const [savedReports, reportRuns, initialSnapshot] = entitlements.features.operational_reports ? await Promise.all([
    getSavedOperationalReports(currentFarm.id), getOperationalReportRuns(currentFarm.id),
    query.snapshot ? getOperationalReportSnapshot(currentFarm.id, query.snapshot) : Promise.resolve(null),
  ]) : [[], [], null];

  return (
    <DashboardShell locale={locale} farmId={currentFarm.id} userEmail={user.email ?? 'gandeo'} farms={farms} backHref={toolsHref} backLabel={labels.back}>
      <DashboardPageContainer className="py-6 md:py-8">
        <section className="mb-6 overflow-hidden rounded-[1.75rem] border border-border bg-card p-5 shadow-sm md:rounded-[2rem] md:p-8">
          <p className="text-sm font-semibold text-primary">{labels.eyebrow}</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-foreground md:text-4xl">{labels.title}</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">{labels.description}</p>
          <p className="mt-4 inline-flex rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary">{labels.access}</p>
        </section>

        {!entitlements.features.operational_reports ? (
          <section className="rounded-3xl border border-border bg-card p-6 shadow-sm md:p-8">
            <h2 className="text-xl font-semibold text-foreground">{labels.upgradeTitle}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{labels.upgradeText}</p>
            <Link href={localizePath(locale, '/precios')} className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">{labels.upgradeAction}</Link>
          </section>
        ) : (
          <OperationalReportsBuilder farmId={currentFarm.id} locale={locale} labels={labels} savedReports={savedReports} initialPresetId={query.preset} initialSnapshot={initialSnapshot} reportRuns={reportRuns} />
        )}
      </DashboardPageContainer>
    </DashboardShell>
  );
}
