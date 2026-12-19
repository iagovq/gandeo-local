import { notFound, redirect } from 'next/navigation';

import { DashboardShell } from '@/components/navigation/DashboardShell';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { CalendarActions } from './CalendarActions';
import { CalendarBoard } from './CalendarBoard';
import { getCurrentUser } from '@/lib/auth/current-user';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { getCalendarEventsForFarm } from '@/lib/domain/calendar/calendar.service';
import {
  ensureCurrentUserProfile,
  getCurrentUserFarms,
  selectCurrentUserFarm,
} from '@/lib/domain/farms/farm.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getMessages } from '@/lib/i18n/request';
import { resolveDashboardReturnHref } from '@/lib/navigation/dashboard-return';
import { createClient } from '@/lib/supabase/server';
import { getFarmCapabilities } from '@/lib/domain/farms/farm-permissions';

export const dynamic = 'force-dynamic';

type CalendarPageProps = {
  params: Promise<{
    locale: string;
  }>;
  searchParams: Promise<{
    farm?: string;
    returnTo?: string;
  }>;
};

export default async function CalendarPage({
  params,
  searchParams,
}: CalendarPageProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const locale: Locale = localeParam;
  const messages = getMessages(locale);
  const dashboard = messages.dashboard;
  const labels = dashboard.calendar;
  const query = await searchParams;
  const [supabase, user] = await Promise.all([
    createClient(),
    getCurrentUser(),
  ]);

  if (!user) {
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/calendar'))}`);
  }

  const [commercialAccess, , farms] = await Promise.all([
    resolveCurrentUserCommercialAccess(),
    ensureCurrentUserProfile(),
    getCurrentUserFarms(),
  ]);

  if (!commercialAccess.allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/calendar'))}&error=subscriptionRequired`);
  }
  const currentFarm = selectCurrentUserFarm(farms, query.farm);
  const canEditFarmData = currentFarm ? getFarmCapabilities(currentFarm.role).canEditFarmData : false;

  if (query.farm && farms.length > 0 && !currentFarm) {
    redirect(localizePath(locale, '/dashboard/calendar'));
  }

  const dashboardPath = currentFarm
    ? `${localizePath(locale, '/dashboard')}?farm=${currentFarm.id}`
    : localizePath(locale, '/dashboard');
  const returnHref = resolveDashboardReturnHref(query.returnTo, locale, dashboardPath);
  const events = currentFarm ? await getCalendarEventsForFarm(currentFarm.id) : [];
  const now = new Date();
  const monthDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;

  return (
    <DashboardShell locale={locale} farmId={currentFarm?.id} userEmail={user.email ?? 'gandeo'} farms={farms} backHref={returnHref} backLabel={labels.back}>

      <DashboardPageContainer className="py-6 md:py-8">
        <div className="mb-5 flex flex-col gap-5 rounded-[1.75rem] border border-border bg-card p-5 shadow-sm md:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-primary">{labels.eyebrow}</p>
              <h1 className="mt-3 text-3xl font-bold text-foreground">{labels.title}</h1>
              <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{labels.description}</p>
            </div>
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            {currentFarm && canEditFarmData ? <CalendarActions farmId={currentFarm.id} labels={labels} /> : null}
            </div>
          </div>
        </div>

        <div className="mb-4">
          <h2 className="text-xl font-bold text-foreground">
            {new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
              month: 'long',
              year: 'numeric',
            }).format(now)}
          </h2>
        </div>

        {currentFarm ? (
          <CalendarBoard
            locale={locale}
            farmId={currentFarm.id}
            initialEvents={events}
            monthDate={monthDate}
            labels={labels}
            canEdit={canEditFarmData}
          />
        ) : null}
      </DashboardPageContainer>
    </DashboardShell>
  );
}
