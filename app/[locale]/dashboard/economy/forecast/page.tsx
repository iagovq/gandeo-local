import { notFound, redirect } from 'next/navigation';

import { ForecastWorkspace } from '@/components/dashboard/finance/ForecastWorkspace';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { DashboardShell } from '@/components/navigation/DashboardShell';
import { getCurrentUser } from '@/lib/auth/current-user';
import { assertCurrentUserFeature } from '@/lib/billing/entitlements';
import { getAnimalsForFarm } from '@/lib/domain/animals/animal.service';
import { getCurrentUserFarms, selectCurrentUserFarm } from '@/lib/domain/farms/farm.service';
import { buildLivestockBaseline } from '@/lib/domain/forecast/livestock-forecast-input';
import { getBirthsForFarm, getBreedingEventsForFarm, getPregnancyChecksForFarm } from '@/lib/domain/reproduction/reproduction.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function ForecastPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ farm?: string }> }) {
  const { locale: rawLocale } = await params;
  if (!isLocale(rawLocale)) notFound();
  const locale: Locale = rawLocale;
  const user = await getCurrentUser();
  if (!user) redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/economy/forecast'))}`);
  const [, farms, query] = await Promise.all([
    assertCurrentUserFeature('professional_finance'),
    getCurrentUserFarms(),
    searchParams,
  ]);
  const farm = selectCurrentUserFarm(farms, query.farm);
  if (!farm) redirect(localizePath(locale, '/dashboard'));
  const [animals, checks, breeding, births] = await Promise.all([
    getAnimalsForFarm(farm.id),
    getPregnancyChecksForFarm(farm.id),
    getBreedingEventsForFarm(farm.id),
    getBirthsForFarm(farm.id),
  ]);
  const breedingCows = animals.filter(
    (animal) => animal.status === 'active' && animal.sex === 'female',
  ).length;
  const baseline = buildLivestockBaseline(
    animals.map((animal) => ({
      id: animal.id,
      status: animal.status,
      birthDate: animal.birthDate,
    })),
    checks.map((check) => ({ animalId: check.animalId, result: check.result, checkedOn: check.checkDate, expectedCalvingOn: check.expectedBirthDate })),
    breeding,
    births.map((birth) => ({ motherAnimalId: birth.motherId, occurredOn: birth.birthDate })),
  );
  return (
    <DashboardShell locale={locale} farmId={farm.id} userEmail={user.email ?? 'gandeo'} farms={farms}>
      <DashboardPageContainer className="py-6 md:py-8">
        <ForecastWorkspace locale={locale} farmId={farm.id} opening={{ breedingCows, pregnantCows: baseline.pregnantCows, calves: baseline.calves, cashCents: 0 }} warnings={baseline.warnings} />
      </DashboardPageContainer>
    </DashboardShell>
  );
}
