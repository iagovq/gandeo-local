import { notFound, redirect } from 'next/navigation';

import { getCurrentUser } from '@/lib/auth/current-user';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { assertCurrentUserFeature } from '@/lib/billing/entitlements';
import {
  ensureCurrentUserProfile,
  getCurrentUserFarms,
  selectCurrentUserFarm,
} from '@/lib/domain/farms/farm.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type AnimalProfitPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ farm?: string }>;
};

export default async function AnimalProfitPage({
  params,
  searchParams,
}: AnimalProfitPageProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const locale: Locale = localeParam;
  const query = await searchParams;
  const [supabase, user] = await Promise.all([
    createClient(),
    getCurrentUser(),
  ]);

  if (!user) {
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/animal-profit'))}`);
  }

  const [commercialAccess, , farms] = await Promise.all([
    resolveCurrentUserCommercialAccess(),
    ensureCurrentUserProfile(),
    getCurrentUserFarms(),
  ]);

  if (!commercialAccess.allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/animal-profit'))}&error=subscriptionRequired`);
  }
  const currentFarm = selectCurrentUserFarm(farms, query.farm);

  if (query.farm && farms.length > 0 && !currentFarm) {
    redirect(localizePath(locale, '/dashboard/animal-profit'));
  }

  if (!currentFarm) {
    redirect(localizePath(locale, '/dashboard'));
  }

  try {
    await assertCurrentUserFeature('animal_profit');
  } catch {
    redirect(`${localizePath(locale, '/dashboard')}?farm=${encodeURIComponent(currentFarm.id)}&billingError=animalProfitUnavailable`);
  }

  redirect(`${localizePath(locale, '/dashboard/economy')}?farm=${encodeURIComponent(currentFarm.id)}#rentabilidad`);
}
