import '@/app/application.css';
import { Suspense } from 'react';
import type { ReactNode } from 'react';
import type { Locale } from '@/lib/i18n/config';
import { getMessages } from '@/lib/i18n/request';
import { GlobalNav, type GlobalNavProps } from './GlobalNav';
import { NotificationBell } from '@/components/dashboard/NotificationBell';
import { UserAccountMenu } from '@/components/dashboard/UserAccountMenu';
import { FarmTopSelector } from '@/components/dashboard/FarmTopSelector';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { LazyGandeoBotWidget } from '@/components/dashboard/LazyGandeoBotWidget';
import { InterfaceModeToggle } from '@/components/dashboard/InterfaceModeToggle';
import type { DashboardInterfaceMode } from '@/lib/domain/dashboard/interface-mode';
import { getNotificationsForFarm, getUnreadNotificationsCount } from '@/lib/domain/notifications/notification.service';
import { PageTransition } from '@/components/ui/PageTransition';
import type { CurrentUserFarm } from '@/lib/domain/farms/farm.types';
import type { Notification } from '@/lib/domain/notifications/notification.types';
import { AnimalMessagesProvider } from '@/components/dashboard/AnimalMessagesContext';
import { pickAnimalMessages } from '@/lib/i18n/animal-messages';
import { FarmAccessProvider } from '@/components/dashboard/FarmAccessContext';
import { DashboardScrollRestoration } from '@/components/dashboard/DashboardScrollRestoration';
import { OfflineRouteGate } from '@/components/offline/OfflineRouteGate';
import { getDashboardModulePreferences } from '@/lib/domain/dashboard/dashboard-module.service';
import { getVisibleDashboardModuleIds } from '@/lib/domain/dashboard/dashboard-module.rules';

type DashboardShellProps = {
  locale: Locale;
  farmId: string | undefined;
  userEmail: string;
  farms?: CurrentUserFarm[];
  children: ReactNode;
  hideNav?: boolean;
  topNavOnly?: boolean;
  hideFloatingAssistant?: boolean;
  interfaceMode?: DashboardInterfaceMode;
  viewEditorHref?: string;
  backHref?: string;
  backLabel?: string;
  previewBase?: string;
  previewView?: 'home' | 'animals' | 'economy' | 'tools' | 'settings';
  previewNotifications?: Notification[];
};

type NotificationLabels = ReturnType<typeof getMessages>['dashboard']['notifications'];

async function NotificationSlot({
  farmId,
  locale,
  labels,
}: {
  farmId: string;
  locale: Locale;
  labels: NotificationLabels;
}) {
  let notifications: Awaited<ReturnType<typeof getNotificationsForFarm>> = [];
  let unreadCount = 0;
  try {
    [notifications, unreadCount] = await Promise.all([
      getNotificationsForFarm(farmId, 10, locale),
      getUnreadNotificationsCount(farmId),
    ]);
  } catch (error) {
    console.error('Error fetching notifications for shell', error);
  }
  return (
    <NotificationBell
      locale={locale}
      farmId={farmId}
      notifications={notifications}
      unreadCount={unreadCount}
      labels={labels}
    />
  );
}


async function DashboardNavigationSlot(props: GlobalNavProps) {
  if (props.previewBase) {
    return <GlobalNav {...props} visibleModuleIds={['home', 'animals', 'economy', 'tools']} />;
  }

  let visibleModuleIds;
  if (props.farmId) {
    try {
      const preferences = await getDashboardModulePreferences(props.farmId);
      visibleModuleIds = getVisibleDashboardModuleIds(preferences);
    } catch (error) {
      console.error('Error fetching dashboard module preferences for shell', error);
    }
  }

  return <GlobalNav {...props} visibleModuleIds={visibleModuleIds} />;
}

export function DashboardShell({
  locale,
  farmId,
  userEmail,
  farms = [],
  children,
  hideNav = false,
  topNavOnly = false,
  hideFloatingAssistant = false,
  interfaceMode = 'advanced',
  viewEditorHref,
  backHref,
  backLabel,
  previewBase,
  previewView,
  previewNotifications = [],
}: DashboardShellProps) {
  const messages = getMessages(locale);
  const dashboard = messages.dashboard;
  const activeFarm = farms.find((farm) => farm.id === farmId);

  const notificationNode = farmId && previewBase ? (
    <NotificationBell
      locale={locale}
      farmId={farmId}
      notifications={previewNotifications}
      unreadCount={previewNotifications.filter((notification) => !notification.readAt).length}
      labels={dashboard.notifications}
      demoMode
    />
  ) : farmId ? (
    <Suspense fallback={<span className="block h-11 w-11 animate-pulse rounded-full bg-muted" aria-hidden="true" />}>
      <NotificationSlot farmId={farmId} locale={locale} labels={dashboard.notifications} />
    </Suspense>
  ) : undefined;

  const userMenuNode = (
    <UserAccountMenu
      locale={locale}
      email={userEmail}
      path="/dashboard"
      farmId={farmId}
      viewEditorHref={viewEditorHref}
      previewBase={previewBase}
      labels={{
        account: dashboard.account,
        language: messages.language,
        theme: messages.theme,
        offlineStorage: messages.offlineStorage,
        signOut: dashboard.signOut,
        viewEditor: dashboard.viewEditor,
      }}
    />
  );

  const themeNode = <ThemeToggle labels={messages.theme} />;
  const farmSelectorLabels = {
    open: dashboard.farmSwitcher.openSelector,
    close: dashboard.farmSwitcher.closeSelector,
    active: dashboard.farmSwitcher.activeFarm,
    list: dashboard.farmSwitcher.listLabel,
    switching: dashboard.farmSwitcher.switching,
  };
  const farmSelectorNode = farmId ? (
    <FarmTopSelector
      farms={farms}
      currentFarmId={farmId}
      label={dashboard.farmSwitcher.selectLabel}
      variant="desktop"
      labels={farmSelectorLabels}
    />
  ) : undefined;
  const mobileFarmSelectorNode = farmId ? (
    <FarmTopSelector
      farms={farms}
      currentFarmId={farmId}
      label={dashboard.farmSwitcher.selectLabel}
      variant="mobile"
      labels={farmSelectorLabels}
    />
  ) : undefined;
  const modeToggleNode = farmId && !previewBase ? (
    <InterfaceModeToggle locale={locale} farmId={farmId} currentMode={interfaceMode} />
  ) : undefined;
  const shellPadding = topNavOnly ? '' : 'pb-24 md:pb-28';

  return (
    <div className={`gandeo-dashboard-viewport min-h-screen min-w-0 max-w-full overflow-x-clip bg-background text-foreground ${shellPadding}`.trim()}>
      {!previewBase ? (
        <Suspense fallback={null}>

        </Suspense>
      ) : null}
      {/* We add pb-24 to ensure the bottom nav/dock doesn't hide content */}
      {(!hideNav || topNavOnly) && (
        <Suspense fallback={null}>
          <DashboardNavigationSlot
            locale={locale}
            farmId={farmId}
            labels={{
              home: dashboard.workspace.sections.overview.label,
              animals: dashboard.workspace.sections.animals.label,
              economy: dashboard.workspace.sections.economy.label,
              tools: dashboard.workspace.sections.tools.label,
              profile: dashboard.account.profile,
              dashboardHome: dashboard.farmSwitcher.dashboardHome,
              assistant: messages.gandeoBot.openLabel,
              assistantClose: messages.gandeoBot.closeLabel,
              toolsShortcuts: {
                cuaderno: dashboard.toolsShortcuts.cuaderno,
                pastures: dashboard.toolsShortcuts.pastures,
                subsidies: dashboard.toolsShortcuts.subsidies,
              },
              economyShortcuts: {
                movements: dashboard.viewEditor.modules.economy.movements.name,
                feed: dashboard.viewEditor.modules.economy.feed.name,
                productionCosts: dashboard.viewEditor.modules.economy['production-costs'].name,
                closing: dashboard.viewEditor.modules.economy.closing.name,
                financialReport: dashboard.economyShortcuts.financialReport,
                forecast: dashboard.economyShortcuts.forecast,
              },
            }}
            themeNode={themeNode}
            farmSelectorNode={farmSelectorNode}
            mobileFarmSelectorNode={mobileFarmSelectorNode}
            modeToggleNode={modeToggleNode}
            userMenuNode={userMenuNode}
            notificationNode={notificationNode}
            backHref={backHref}
            backLabel={backLabel}
            hideBottomNav={topNavOnly}
            hideAssistantButton={hideFloatingAssistant}
            previewBase={previewBase}
            previewView={previewView}
          />
        </Suspense>
      )}

      <AnimalMessagesProvider messages={pickAnimalMessages(messages.dashboard)}>
      <FarmAccessProvider role={previewBase ? 'viewer' : activeFarm?.role ?? 'viewer'}>
        <DashboardScrollRestoration />
        {activeFarm?.role === 'viewer' && !previewBase ? (
          <div role="status" aria-live="polite" className="pointer-events-none fixed left-1/2 top-20 z-40 -translate-x-1/2 rounded-full border border-border bg-card/95 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-lg backdrop-blur">
            {locale === 'gl' ? 'Modo só lectura' : 'Modo solo lectura'}
          </div>
        ) : null}
        <PageTransition>
          {previewBase ? children : (
            <OfflineRouteGate farmId={farmId} locale={locale}>
              {children}
            </OfflineRouteGate>
          )}
        </PageTransition>
      </FarmAccessProvider>
      </AnimalMessagesProvider>

      {!previewBase && !hideFloatingAssistant ? <LazyGandeoBotWidget farmId={farmId} locale={locale} labels={messages.gandeoBot} /> : null}
    </div>
  );
}
