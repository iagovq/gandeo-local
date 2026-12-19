import { notFound, redirect } from 'next/navigation';

import { ProductionCostsPanel } from '@/components/dashboard/ProductionCostsPanel';
import { DashboardShell } from '@/components/navigation/DashboardShell';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { getCurrentUser } from '@/lib/auth/current-user';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { getFarmCapabilities } from '@/lib/domain/farms/farm-permissions';
import {
  ensureCurrentUserProfile,
  getCurrentUserFarms,
  selectCurrentUserFarm,
} from '@/lib/domain/farms/farm.service';
import {
  getProductionCostComparisonForFarms,
  getProductionCostSnapshotForFarm,
} from '@/lib/domain/production-costs/production-costs.service';
import { normalizeProductionCostYear } from '@/lib/domain/production-costs/production-costs.rules';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getMessages } from '@/lib/i18n/request';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type ProductionCostsPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    farm?: string;
    year?: string;
    productionCostMessage?: string;
    productionCostError?: string;
  }>;
};

export default async function ProductionCostsPage({ params, searchParams }: ProductionCostsPageProps) {
  const { locale: localeParam } = await params;
  if (!isLocale(localeParam)) notFound();

  const locale: Locale = localeParam;
  const messages = getMessages(locale);
  const query = await searchParams;
  const year = normalizeProductionCostYear(query.year ?? new Date().getFullYear());
  const [supabase, user] = await Promise.all([
    createClient(),
    getCurrentUser(),
  ]);

  if (!user) {
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/economy/production-costs'))}`);
  }

  const [commercialAccess, , farms] = await Promise.all([
    resolveCurrentUserCommercialAccess(),
    ensureCurrentUserProfile(),
    getCurrentUserFarms(),
  ]);

  if (!commercialAccess.allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/economy/production-costs'))}&error=subscriptionRequired`);
  }
  const currentFarm = selectCurrentUserFarm(farms, query.farm);
  if (query.farm && farms.length > 0 && !currentFarm) redirect(localizePath(locale, '/dashboard/economy/production-costs'));
  if (!currentFarm) redirect(localizePath(locale, '/dashboard'));

  const [snapshot, comparison] = await Promise.all([
    getProductionCostSnapshotForFarm(currentFarm.id, year),
    getProductionCostComparisonForFarms(farms.map((farm) => ({ id: farm.id, name: farm.name })), year),
  ]);
  const capabilities = getFarmCapabilities(currentFarm.role);
  const labels = messages.dashboard.productionCosts;

  return (
    <DashboardShell
      locale={locale}
      farmId={currentFarm.id}
      userEmail={user.email ?? 'gandeo'}
      farms={farms}
      backHref={`${localizePath(locale, '/dashboard/economy')}?farm=${encodeURIComponent(currentFarm.id)}`}
      backLabel={labels.backToEconomy}
    >
      <DashboardPageContainer className="py-6 md:py-8">
        <ProductionCostsPanel
          locale={locale}
          farmId={currentFarm.id}
          farmName={currentFarm.name}
          year={year}
          snapshot={snapshot}
          comparison={comparison}
          labels={labels}
          canEdit={capabilities.canEditFarmData}
          message={query.productionCostMessage}
          error={query.productionCostError}
        />
      </DashboardPageContainer>
    </DashboardShell>
  );
}
