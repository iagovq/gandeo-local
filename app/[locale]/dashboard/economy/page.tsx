
import { notFound, redirect } from 'next/navigation';

import { AnimalProfitPanel } from '@/components/dashboard/AnimalProfitPanel';
import { EconomyPanel } from '@/components/dashboard/EconomyPanel';
import { ClosingPreview } from '@/components/dashboard/ClosingPreview';
import { FeedPanel } from '@/components/dashboard/FeedPanel';
import { MarketValuationPanel } from '@/components/dashboard/MarketValuationPanel';
import { FinancialHealthPanel } from '@/components/dashboard/finance/FinancialHealthPanel';
import { ProductionCostsPreview } from '@/components/dashboard/ProductionCostsPreview';
import { DairyCommercialPanel } from '@/components/dashboard/dairy/DairyCommercialPanel';
import { DairyAnalyticsPanel } from '@/components/dashboard/dairy/DairyAnalyticsPanel';
import { DairyForecastPanel } from '@/components/dashboard/dairy/DairyForecastPanel';
import { DairyProcessingPanel } from '@/components/dashboard/dairy/DairyProcessingPanel';
import { DashboardShell } from '@/components/navigation/DashboardShell';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { getCurrentUserEntitlements } from '@/lib/billing/entitlements';
import { getAnimalsForFarm } from '@/lib/domain/animals/animal.service';
import { getContactsForFarm } from '@/lib/domain/contacts/contact.service';
import { getDocumentsForFarm } from '@/lib/domain/documents/document.service';
import {
  ensureCurrentUserProfile,
  getFarmProductionSettings,
  getCurrentUserFarms,
  selectCurrentUserFarm,
} from '@/lib/domain/farms/farm.service';
import {
  getTransactionAnimalLinksForFarm,
  getTransactionsForFarm,
} from '@/lib/domain/transactions/transaction.service';
import { getLotsForFarm } from '@/lib/domain/lots/lot.service';
import { getAnimalProfitability } from '@/lib/domain/reports/animal-profit.service';
import { getFarmMarketValuation } from '@/lib/domain/market-valuation/market-valuation.service';
import { getFeedMovementsForFarm, getFeedProductsForFarm } from '@/lib/domain/feed/feed.service';
import {
  getAnimalFeedAssignmentsForFarm,
  getAnimalFeedOverridesForFarm,
  getAnimalFeedRecordsForFarm,
  getFeedPlanLotAssignmentsForFarm,
  getFeedPlansForFarm,
} from '@/lib/domain/feed/feed-plan.service';
import {
  isAnimalActiveAtPeriodEnd,
  isDateInEconomyPeriod,
  normalizeEconomyPeriod,
} from '@/lib/domain/economy/economy-period';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getMessages } from '@/lib/i18n/request';
import { createClient } from '@/lib/supabase/server';
import { DashboardViewEditor, type DashboardViewModuleDescriptor } from '@/components/dashboard/DashboardViewEditor';
import { getDashboardViewModuleIds } from '@/lib/domain/dashboard/dashboard-view.rules';
import { getDashboardViewPreference } from '@/lib/domain/dashboard/dashboard-view.service';
import { getFarmProductCapabilities } from '@/lib/domain/production-profile/production-profile.rules';
import { getDairyCommercialSnapshot } from '@/lib/domain/dairy-core/dairy-commercial.service';
import { getDairyAdvancedSnapshot } from '@/lib/domain/dairy-analytics/dairy-analytics.service';
import { getDairyProcessingSnapshot } from '@/lib/domain/dairy-processing/dairy-processing.service';

export const dynamic = 'force-dynamic';

type EconomyPageProps = {
  params: Promise<{
    locale: string;
  }>;
  searchParams: Promise<{
    farm?: string;
    month?: string;
    year?: string;
    transactionMessage?: string;
    exportMessage?: string;
    feedMessage?: string;
    feedError?: string;
    editView?: string;
  }>;
};

export default async function EconomyPage({
  params,
  searchParams,
}: EconomyPageProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const locale: Locale = localeParam;
  const messages = getMessages(locale);
  const dashboard = messages.dashboard;
  const labels = dashboard.economy;
  const query = await searchParams;
  const period = normalizeEconomyPeriod(query.month, query.year);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims) {
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/economy'))}`);
  }

  const [commercialAccess, , farms, entitlements] = await Promise.all([
    resolveCurrentUserCommercialAccess(),
    ensureCurrentUserProfile(),
    getCurrentUserFarms(),
    getCurrentUserEntitlements(),
  ]);

  if (!commercialAccess.allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/economy'))}&error=subscriptionRequired`);
  }
  const currentFarm = selectCurrentUserFarm(farms, query.farm);

  if (query.farm && farms.length > 0 && !currentFarm) {
    redirect(localizePath(locale, '/dashboard/economy'));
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

  const canViewProfitability = entitlements.features.animal_profit;
  const canViewAnimalProfit = canViewProfitability && capabilities.beefMarketValuation;
  const [transactions, animals, contacts, transactionAnimalLinks, documents, animalProfitAnimals, lots, marketValuation, feedProducts, feedMovements, feedPlans, feedAssignments, feedLotAssignments, feedOverrides, feedRecords, dairyCommercial, dairyAdvanced, dairyProcessing, viewPreference] =
    await Promise.all([
      getTransactionsForFarm(currentFarm.id),
      getAnimalsForFarm(currentFarm.id),
      getContactsForFarm(currentFarm.id),
      getTransactionAnimalLinksForFarm(currentFarm.id),
      getDocumentsForFarm(currentFarm.id),
      canViewProfitability ? getAnimalProfitability(currentFarm.id) : Promise.resolve([]),
      entitlements.features.lots ? getLotsForFarm(currentFarm.id) : Promise.resolve([]),
      canViewAnimalProfit ? getFarmMarketValuation(currentFarm.id) : Promise.resolve(null),
      getFeedProductsForFarm(currentFarm.id).catch(() => []),
      getFeedMovementsForFarm(currentFarm.id).catch(() => []),
      getFeedPlansForFarm(currentFarm.id).catch(() => []),
      getAnimalFeedAssignmentsForFarm(currentFarm.id).catch(() => []),
      getFeedPlanLotAssignmentsForFarm(currentFarm.id).catch(() => []),
      getAnimalFeedOverridesForFarm(currentFarm.id).catch(() => []),
      getAnimalFeedRecordsForFarm(currentFarm.id).catch(() => []),
      capabilities.milkCommercial ? getDairyCommercialSnapshot(currentFarm.id).catch(() => null) : Promise.resolve(null),
      capabilities.dairyForecast || capabilities.dairyAnalytics
        ? getDairyAdvancedSnapshot(currentFarm.id).catch(() => null)
        : Promise.resolve(null),
      capabilities.dairyProcessing
        ? getDairyProcessingSnapshot(currentFarm.id).catch(() => null)
        : Promise.resolve(null),
      getDashboardViewPreference(
        currentFarm.id,
        'economy',
        getDashboardViewModuleIds('economy', entitlements.features, capabilities),
      ),
    ]);
  const periodTransactions = transactions.filter((transaction) =>
    transaction.status === 'confirmed' &&
    isDateInEconomyPeriod(transaction.date, transaction.createdAt, period),
  );
  const periodBalance = periodTransactions.reduce((total, transaction) => {
    const amount = Number(transaction.totalAmount);
    if (!Number.isFinite(amount)) {
      return total;
    }

    return total + (transaction.type === 'income' ? amount : -amount);
  }, 0);
  const periodAnimalCount = animals.filter((animal) =>
    isAnimalActiveAtPeriodEnd(animal, period),
  ).length;
  const transactionDocumentIds = new Set(
    transactions
      .map((transaction) => transaction.documentId)
      .filter((documentId): documentId is string => Boolean(documentId)),
  );
  const pendingDocuments = documents
    .filter((document) =>
      document.status === 'confirmed' &&
      ['invoice_purchase', 'invoice_sale'].includes(document.documentType) &&
      Number(document.totalAmount) > 0 &&
      !transactionDocumentIds.has(document.id),
    )
    .map((document) => ({
      id: document.id,
      title: document.title,
      totalAmount: document.totalAmount ?? '',
      currency: document.currency,
      documentType: document.documentType,
    }));
  const periodPendingDocumentsCount = documents.filter((document) =>
    ['received', 'pending_review', 'error'].includes(document.status) &&
    isDateInEconomyPeriod(document.documentDate, document.createdAt, period),
  ).length;
  const moduleLabels = dashboard.viewEditor.modules.economy;
  const viewModules: DashboardViewModuleDescriptor[] = [
    {
      id: 'movements',
      name: moduleLabels.movements.name,
      description: moduleLabels.movements.description,
      content: (
        <EconomyPanel
          locale={locale}
          labels={labels}
          transactions={periodTransactions}
          contacts={contacts}
          animals={animals}
          farmId={currentFarm.id}
          period={period}
          periodAnimalCount={periodAnimalCount}
          transactionAnimalLinks={transactionAnimalLinks}
          pendingDocuments={pendingDocuments}
          transactionMessage={query.transactionMessage}
          showAllTransactions
          canGenerateMonthlyReport={entitlements.features.monthly_report}
          canExportDocumentsZip={entitlements.features.document_zip_export}
        />
      ),
    },
    ...(capabilities.milkCommercial && dairyCommercial ? [{
      id: 'milk-commercial' as const,
      name: moduleLabels['milk-commercial'].name,
      description: moduleLabels['milk-commercial'].description,
      content: <DairyCommercialPanel farmId={currentFarm.id} locale={locale} snapshot={dairyCommercial} contacts={contacts} labels={dashboard.dairy} />,
    }] : []),
    ...(capabilities.dairyAnalytics && dairyAdvanced ? [{
      id: 'dairy-margin' as const,
      name: moduleLabels['dairy-margin'].name,
      description: moduleLabels['dairy-margin'].description,
      content: <DairyAnalyticsPanel snapshot={dairyAdvanced.analytics} locale={locale} labels={dashboard.dairy} />,
    }] : []),
    ...(capabilities.dairyForecast && dairyAdvanced ? [{
      id: 'dairy-forecast' as const,
      name: moduleLabels['dairy-forecast'].name,
      description: moduleLabels['dairy-forecast'].description,
      content: (
        <DairyForecastPanel
          farmId={currentFarm.id}
          locale={locale}
          forecasts={dairyAdvanced.forecasts}
          labels={dashboard.dairy}
          suggestedMonthlyLiters={(dairyAdvanced.analytics.production.average30DaysLiters ?? 0) * 30}
        />
      ),
    }] : []),
    ...(capabilities.dairyProcessing && dairyProcessing ? [{
      id: 'dairy-processing' as const,
      name: moduleLabels['dairy-processing'].name,
      description: moduleLabels['dairy-processing'].description,
      content: <DairyProcessingPanel farmId={currentFarm.id} locale={locale} snapshot={dairyProcessing} labels={dashboard.dairy} />,
    }] : []),
    ...(entitlements.features.professional_finance ? [{
      id: 'financial-health' as const,
      name: moduleLabels['financial-health'].name,
      description: moduleLabels['financial-health'].description,
      content: <FinancialHealthPanel locale={locale} farmId={currentFarm.id} />,
    }] : []),
    {
      id: 'production-costs' as const,
      name: moduleLabels['production-costs'].name,
      description: moduleLabels['production-costs'].description,
      content: <ProductionCostsPreview locale={locale} farmId={currentFarm.id} labels={dashboard.productionCosts} />,
    },
    ...(canViewProfitability ? [{
      id: 'profitability' as const,
      name: moduleLabels.profitability.name,
      description: moduleLabels.profitability.description,
      content: (
        <section id="rentabilidad" className="scroll-mt-24">
          <div className="mb-4">
            <p className="text-sm font-semibold text-primary">{dashboard.animalProfit.eyebrow}</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
              {dashboard.animalProfit.title}
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
              {dashboard.animalProfit.description}
            </p>
          </div>
          <AnimalProfitPanel
            locale={locale}
            animals={animalProfitAnimals}
            labels={dashboard.animalProfit}
            farmId={currentFarm.id}
            fullAnimals={animals}
            lots={lots}
            animalLabels={dashboard.animals}
            canUseLots={entitlements.features.lots}
            marketValuation={marketValuation}
            marketLabels={dashboard.marketValuation}
          />
        </section>
      ),
    }] : []),
    {
      id: 'feed',
      name: moduleLabels.feed.name,
      description: moduleLabels.feed.description,
      content: (
        <FeedPanel
          locale={locale}
          farmId={currentFarm.id}
          products={feedProducts}
          movements={feedMovements}
          plans={feedPlans}
          assignments={feedAssignments}
          lots={lots}
          lotAssignments={feedLotAssignments}
          overrides={feedOverrides}
          records={feedRecords}
          animals={animals}
          labels={dashboard.feed}
          message={query.feedMessage}
          error={query.feedError}
        />
      ),
    },
    ...(canViewAnimalProfit ? [{
      id: 'market-valuation' as const,
      name: moduleLabels['market-valuation'].name,
      description: moduleLabels['market-valuation'].description,
      content: marketValuation ? (
        <MarketValuationPanel valuation={marketValuation} locale={locale} labels={dashboard.marketValuation} showAnimalTable={false} />
      ) : (
        <div className="rounded-3xl border border-border bg-card p-6 text-sm text-muted-foreground">
          {dashboard.marketValuation.title}
        </div>
      ),
    }] : []),
    {
      id: 'closing',
      name: moduleLabels.closing.name,
      description: moduleLabels.closing.description,
      content: (
        <ClosingPreview
          locale={locale}
          farmId={currentFarm.id}
          period={period}
          pendingDocumentsCount={periodPendingDocumentsCount}
          confirmedTransactionsCount={periodTransactions.length}
          balance={periodBalance}
          labels={dashboard.closing}
        />
      ),
    },
  ];

  return (
    <DashboardShell
      locale={locale}
      farmId={currentFarm.id}
      userEmail={claims.email ?? 'gandeo'}
      farms={farms}
      viewEditorHref={`${localizePath(locale, '/dashboard/economy')}?farm=${encodeURIComponent(currentFarm.id)}&editView=1`}
    >

      <DashboardPageContainer className="py-6 md:py-8">
        <div className="mb-8 px-2 md:mb-10 md:px-4">
          <p className="text-sm font-semibold text-primary">{labels.pageEyebrow}</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">
            {labels.pageTitle}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
            {labels.pageDescription}
          </p>
        </div>

        {query.exportMessage === 'rateLimited' ? (
          <p role="status" className="mb-5 rounded-2xl border border-warning/35 bg-warning-muted px-4 py-3 text-sm font-medium text-warning">
            {dashboard.documentsExport.rateLimited}
          </p>
        ) : null}

        <DashboardViewEditor
          key={`economy-${query.editView === '1' ? 'editing' : 'viewing'}`}
          locale={locale}
          farmId={currentFarm.id}
          viewId="economy"
          preferences={viewPreference}
          modules={viewModules}
          labels={dashboard.viewEditor}
          initialEditing={query.editView === '1'}
          gridClassName="grid-cols-1 gap-6 md:gap-8"
        />
      </DashboardPageContainer>
    </DashboardShell>
  );
}
