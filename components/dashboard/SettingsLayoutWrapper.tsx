import type { ReactNode } from 'react';

import { DashboardShell } from '@/components/navigation/DashboardShell';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { SettingsNav } from '@/components/dashboard/SettingsNav';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';
import type { CurrentUserFarm } from '@/lib/domain/farms/farm.types';

type SettingsLayoutWrapperProps = {
  locale: Locale;
  userEmail: string;
  farms: CurrentUserFarm[];
  currentFarm: CurrentUserFarm | null | undefined;
  messages: Messages;
  children: ReactNode;
};

export function SettingsLayoutWrapper({ 
  locale, 
  userEmail, 
  farms, 
  currentFarm, 
  messages, 
  children 
}: SettingsLayoutWrapperProps) {
  const dashboard = messages.dashboard;
  const settings = dashboard.settings;

  return (
    <DashboardShell locale={locale} farmId={currentFarm?.id} userEmail={userEmail} farms={farms}>
      <DashboardPageContainer className="py-5 md:py-7">
        <div className="mb-6 md:mb-8">
          <p className="text-sm font-bold uppercase tracking-wide text-primary">
            {settings.eyebrow}
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            {settings.title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {settings.description}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_1fr] md:gap-8">
          <aside className="sticky top-20 z-30 w-full self-start md:top-28">
            <SettingsNav
              locale={locale}
              farmId={currentFarm?.id}
              labels={settings.tabs}
              mobileLabels={{
                menu: settings.mobileMenu,
                description: settings.mobileMenuDescription,
                open: settings.openMenu,
                close: settings.closeMenu,
              }}
            />
          </aside>
          <div className="min-w-0 flex-1">
            {children}
          </div>
        </div>
      </DashboardPageContainer>
    </DashboardShell>
  );
}
