import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { SubsidiesReadinessPanel } from '@/components/dashboard/SubsidiesReadinessPanel';
import { TerneraGallegaPanel } from '@/components/dashboard/TerneraGallegaPanel';
import { DashboardShell } from '@/components/navigation/DashboardShell';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { getCurrentUser } from '@/lib/auth/current-user';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { getDocumentsForFarm } from '@/lib/domain/documents/document.service';
import {
  ensureCurrentUserProfile,
  getCurrentUserFarms,
  selectCurrentUserFarm,
} from '@/lib/domain/farms/farm.service';
// Newsletter subscription moved to settings
import { getSubsidyReadinessForDocuments } from '@/lib/domain/subsidies/subsidy.service';
import { getUgmKpiForFarm } from '@/lib/domain/animals/ugm.service';
import { getTerneraGallegaSummary } from '@/lib/domain/animals/ixp.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getMessages } from '@/lib/i18n/request';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type SubsidiesPageProps = {
  params: Promise<{
    locale: string;
  }>;
  searchParams: Promise<{
    farm?: string;
  }>;
};

export default async function SubsidiesPage({
  params,
  searchParams,
}: SubsidiesPageProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const locale: Locale = localeParam;
  const messages = getMessages(locale);
  const dashboard = messages.dashboard;
  const labels = dashboard.subsidies;
  const query = await searchParams;
  const [supabase, user] = await Promise.all([
    createClient(),
    getCurrentUser(),
  ]);
  const subsidiesPath = localizePath(locale, '/dashboard/subsidies');

  if (!user) {
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(subsidiesPath)}`);
  }

  const [commercialAccess, , farms] = await Promise.all([
    resolveCurrentUserCommercialAccess(),
    ensureCurrentUserProfile(),
    getCurrentUserFarms(),
  ]);

  if (!commercialAccess.allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(subsidiesPath)}&error=subscriptionRequired`);
  }

  const currentFarm = selectCurrentUserFarm(farms, query.farm);

  if (query.farm && farms.length > 0 && !currentFarm) {
    redirect(localizePath(locale, '/dashboard/subsidies'));
  }

  if (!currentFarm) {
    redirect(localizePath(locale, '/dashboard'));
  }

  const [documents, ugmKpi, ixpSummary] = await Promise.all([
    getDocumentsForFarm(currentFarm.id),
    getUgmKpiForFarm(currentFarm.id).catch(() => null),
    getTerneraGallegaSummary(currentFarm.id).catch(() => null),
  ]);
  const summary = getSubsidyReadinessForDocuments(documents);
  const farmQuery = `?farm=${encodeURIComponent(currentFarm.id)}`;
  const dashboardPath = `${localizePath(locale, '/dashboard')}${farmQuery}`;
  const documentsPath = `${localizePath(locale, '/dashboard')}${farmQuery}#documents`;

  return (
    <DashboardShell locale={locale} farmId={currentFarm.id} userEmail={user.email ?? 'gandeo'} farms={farms} backHref={dashboardPath} backLabel={labels.back}>

      <DashboardPageContainer className="py-6 md:py-8">
        <section className="mb-6 overflow-hidden rounded-[2rem] border border-border bg-card shadow-sm">
          <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-end md:p-8">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-primary">{labels.eyebrow}</p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">
                {labels.title}
              </h1>
              <p className="mt-3 text-sm leading-6 text-muted-foreground xl:whitespace-nowrap">
                {labels.pageDescription}
              </p>
            </div>
            <Link
              href={documentsPath}
              className="inline-flex h-10 w-fit items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {labels.uploadDocuments}
            </Link>
          </div>
        </section>

        {ixpSummary && ixpSummary.pendingCount > 0 ? (
          <TerneraGallegaPanel 
            locale={locale} 
            farmId={currentFarm.id} 
            summary={ixpSummary} 
            labels={messages.dashboard.animals} 
          />
        ) : null}

        <SubsidiesReadinessPanel
          locale={locale}
          farmId={currentFarm.id}
          summary={summary}
          labels={labels}
          documentTypeLabels={messages.dashboard.documentModule.typeLabels}
          showDetailLink={false}
          ugmKpi={ugmKpi}
          compact
        />
      </DashboardPageContainer>
    </DashboardShell>
  );
}
