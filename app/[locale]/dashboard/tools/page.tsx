import { notFound, redirect } from 'next/navigation';
import { DashboardShell } from '@/components/navigation/DashboardShell';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { DocumentsPanel } from '@/components/dashboard/DocumentsPanel';
import { SubsidiesReadinessPanel } from '@/components/dashboard/SubsidiesReadinessPanel';
import { PasturesPreview } from '@/components/dashboard/PasturesPreview';
import { CuadernoPreview } from '@/components/dashboard/CuadernoPreview';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { getCurrentUserEntitlements } from '@/lib/billing/entitlements';
import { ensureCurrentUserProfile, getCurrentUserFarms, getFarmProductionSettings, selectCurrentUserFarm } from '@/lib/domain/farms/farm.service';
import { getDocumentsForFarm } from '@/lib/domain/documents/document.service';
import { getFarmCapabilities } from '@/lib/domain/farms/farm-permissions';
import { getSubsidyReadinessForDocuments } from '@/lib/domain/subsidies/subsidy.service';
import { getPasturesForFarm } from '@/lib/domain/pastures/pasture.service';
import { getCuadernoEntriesForFarm } from '@/lib/domain/cuaderno/cuaderno.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getMessages } from '@/lib/i18n/request';
import { createClient } from '@/lib/supabase/server';
import { DashboardViewEditor, type DashboardViewModuleDescriptor } from '@/components/dashboard/DashboardViewEditor';
import { getDashboardViewModuleIds } from '@/lib/domain/dashboard/dashboard-view.rules';
import { getDashboardViewPreference } from '@/lib/domain/dashboard/dashboard-view.service';
import { getFarmProductCapabilities } from '@/lib/domain/production-profile/production-profile.rules';
import { OperationalReportsPreview } from '@/components/dashboard/OperationalReportsPreview';

export const dynamic = 'force-dynamic';

type ToolsPageProps = {
  params: Promise<{
    locale: string;
  }>;
  searchParams: Promise<{
    farm?: string;
    documentMessage?: string;
    documentError?: string;
    editView?: string;
    open?: string;
  }>;
};

export default async function ToolsPage({
  params,
  searchParams,
}: ToolsPageProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const locale: Locale = localeParam;
  const messages = getMessages(locale);
  const dashboard = messages.dashboard;
  const workspace = dashboard.workspace;
  const query = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims) {
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/tools'))}`);
  }

  const [commercialAccess, , entitlements, farms] = await Promise.all([
    resolveCurrentUserCommercialAccess(),
    ensureCurrentUserProfile(),
    getCurrentUserEntitlements(),
    getCurrentUserFarms(),
  ]);

  if (!commercialAccess.allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/tools'))}&error=subscriptionRequired`);
  }
  const currentFarm = selectCurrentUserFarm(farms, query.farm);

  if (query.farm && farms.length > 0 && !currentFarm) {
    redirect(localizePath(locale, '/dashboard/tools'));
  }

  if (!currentFarm) {
    redirect(localizePath(locale, '/dashboard'));
  }

  const productionSettings = await getFarmProductionSettings(currentFarm.id, currentFarm.farmType);
  const capabilities = getFarmProductCapabilities({
    farmType: currentFarm.farmType,
    settings: productionSettings,
    entitlements: entitlements.features,
  });

  const [documents, cuadernoEntries, pasturesResult, viewPreference] = await Promise.all([
    getDocumentsForFarm(currentFarm.id),
    getCuadernoEntriesForFarm(currentFarm.id, locale, { limit: 12 }).catch(() => []),
    entitlements.features.pastures
      ? getPasturesForFarm(currentFarm.id)
        .then((pastures) => ({ pastures, unavailable: false }))
        .catch(() => ({ pastures: [], unavailable: true }))
      : Promise.resolve({ pastures: [], unavailable: false }),
    getDashboardViewPreference(
      currentFarm.id,
      'tools',
      getDashboardViewModuleIds('tools', entitlements.features, capabilities),
    ),
  ]);
  const planFeatures = entitlements.features;
  const subsidySummary = getSubsidyReadinessForDocuments(documents);
  const moduleLabels = dashboard.viewEditor.modules.tools;
  const viewModules: DashboardViewModuleDescriptor[] = [
    {
      id: 'documents',
      name: moduleLabels.documents.name,
      description: moduleLabels.documents.description,
      className: 'xl:col-span-4',
      sectionStart: {
        id: 'tools-documents',
        eyebrow: workspace.sections.documents.eyebrow,
        title: workspace.sections.documents.title,
        editable: true,
        className: 'xl:col-span-4',
      },
      content: (
        <DocumentsPanel
          locale={locale}
          farmId={currentFarm.id}
          documents={documents}
          messages={dashboard.documentModule}
          processingLabels={dashboard.documentDetail}
          uploadMessage={query.documentMessage}
          uploadError={query.documentError}
        />
      ),
    },
    {
      id: 'subsidies',
      name: moduleLabels.subsidies.name,
      description: moduleLabels.subsidies.description,
      className: 'xl:col-span-4',
      sectionStart: {
        id: 'tools-subsidies',
        eyebrow: workspace.sections.subsidies.eyebrow,
        title: workspace.sections.subsidies.title,
        editable: true,
        className: 'xl:col-span-4',
      },
      content: (
        <SubsidiesReadinessPanel
          locale={locale}
          farmId={currentFarm.id}
          summary={subsidySummary}
          labels={dashboard.subsidies}
          documentTypeLabels={dashboard.documentModule.typeLabels}
          preview
        />
      ),
    },
    ...(planFeatures.pastures ? [{
      id: 'pastures' as const,
      name: moduleLabels.pastures.name,
      description: moduleLabels.pastures.description,
      className: 'xl:col-span-4',
      sectionStart: {
        id: 'tools-tools',
        eyebrow: dashboard.pastures.eyebrow,
        title: dashboard.pastures.cardTitle,
        editable: true,
        className: 'xl:col-span-4',
      },
      content: (
        <PasturesPreview
          locale={locale}
          farmId={currentFarm.id}
          pastures={pasturesResult.pastures}
          unavailable={pasturesResult.unavailable}
          labels={dashboard.pastures}
        />
      ),
    }] : []),
    {
      id: 'cuaderno',
      name: moduleLabels.cuaderno.name,
      description: moduleLabels.cuaderno.description,
      className: 'xl:col-span-4',
      sectionStart: {
        id: 'tools-cuaderno',
        eyebrow: dashboard.cuaderno.eyebrow,
        title: dashboard.cuaderno.title,
        description: dashboard.cuaderno.description,
        editable: true,
        className: 'xl:col-span-4',
      },
      content: (
        <CuadernoPreview
          locale={locale}
          farmId={currentFarm.id}
          entries={cuadernoEntries}
          labels={dashboard.cuaderno}
          open={query.open === 'cuaderno'}
          canRegisterActivity={planFeatures.pastures && getFarmCapabilities(currentFarm.role).canEditFarmData}
        />
      ),
    },
    ...(planFeatures.operational_reports ? [{
      id: 'reports' as const,
      name: moduleLabels.reports.name,
      description: moduleLabels.reports.description,
      className: 'xl:col-span-4',
      sectionStart: {
        id: 'tools-reports',
        eyebrow: dashboard.operationalReports.sectionEyebrow,
        title: dashboard.operationalReports.sectionTitle,
        description: dashboard.operationalReports.sectionDescription,
        editable: true,
        className: 'xl:col-span-4',
      },
      content: (
        <OperationalReportsPreview
          locale={locale}
          farmId={currentFarm.id}
          labels={dashboard.operationalReports}
        />
      ),
    }] : []),
  ];

  return (
    <DashboardShell
      locale={locale}
      farmId={currentFarm.id}
      userEmail={claims.email ?? 'gandeo'}
      farms={farms}
      viewEditorHref={`${localizePath(locale, '/dashboard/tools')}?farm=${encodeURIComponent(currentFarm.id)}&editView=1`}
    >
      <DashboardPageContainer className="py-6 md:py-8">
        <h1 className="sr-only">{workspace.sections.tools.label}</h1>
        <DashboardViewEditor
          key={`tools-${query.editView === '1' ? 'editing' : 'viewing'}`}
          locale={locale}
          farmId={currentFarm.id}
          viewId="tools"
          preferences={viewPreference}
          modules={viewModules}
          labels={dashboard.viewEditor}
          initialEditing={query.editView === '1'}
          gridClassName="grid-cols-1 gap-5 xl:grid-cols-4"
        />
      </DashboardPageContainer>
    </DashboardShell>
  );
}
