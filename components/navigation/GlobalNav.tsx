'use client';

import { useEffect, useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { Home, Wrench, X } from 'lucide-react';
import { GandeoCowIcon } from '@/components/icons/GandeoCowIcon';
import { GandinoIcon } from '@/components/icons/GandinoIcon';
import Link, { useLinkStatus } from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { localizePath } from '@/lib/i18n/navigation';
import type { Locale } from '@/lib/i18n/config';
import {
  DEFAULT_DASHBOARD_MODULE_ORDER,
  type DashboardModuleId,
} from '@/lib/domain/dashboard/dashboard-module.types';
import { GandeoLogo } from '@/components/brand/GandeoLogo';
import { LiquidCluster, LiquidPill } from '@/components/ui/liquid';
import { DashboardPageContainer } from './DashboardPageContainer';
import { DashboardBackLink } from './DashboardBackLink';
import { DashboardShortcutMenu } from './DashboardShortcutMenu';

export type GlobalNavProps = {
  locale: Locale;
  farmId: string | undefined;
  visibleModuleIds?: DashboardModuleId[];
  labels: {
    home: string;
    animals: string;
    economy: string;
    tools: string;
    profile: string;
    dashboardHome: string;
    assistant: string;
    assistantClose: string;
    toolsShortcuts: {
      cuaderno: string;
      pastures: string;
      subsidies: string;
    };
    economyShortcuts: {
      movements: string;
      feed: string;
      productionCosts: string;
      closing: string;
      financialReport: string;
      forecast: string;
    };
  };
  themeNode: React.ReactNode;
  farmSelectorNode?: React.ReactNode;
  mobileFarmSelectorNode?: React.ReactNode;
  modeToggleNode?: React.ReactNode;
  userMenuNode: React.ReactNode;
  notificationNode?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  hideBottomNav?: boolean;
  hideAssistantButton?: boolean;
  previewBase?: string;
  previewView?: 'home' | 'animals' | 'economy' | 'tools' | 'settings';
};

type NavIconProps = {
  className?: string;
};

type NavItem = {
  id: DashboardModuleId;
  label: string;
  href: string;
  icon: ComponentType<NavIconProps>;
  match: (path: string) => boolean;
};

function EuroCoinIcon({ className }: NavIconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M16 7.8a5 5 0 1 0 0 8.4" />
      <path d="M7.5 10.2h6" />
      <path d="M7.5 13.8h5.5" />
    </svg>
  );
}

function NavigationItemContent({
  Icon,
  label,
  isActive,
}: {
  Icon: ComponentType<NavIconProps>;
  label: string;
  isActive: boolean;
}) {
  const { pending } = useLinkStatus();

  return (
    <>
      {isActive ? (
        <LiquidPill
          layoutId="liquid-nav-bubble"
          active
          className="absolute inset-0 z-0 border-0 bg-primary"
        >
          <span aria-hidden="true" />
        </LiquidPill>
      ) : null}
      <LiquidCluster className={`relative z-10 flex h-full w-full items-center justify-center min-w-0 gap-2 whitespace-nowrap ${pending ? 'opacity-70' : ''}`}>
        <span className="grid h-6 w-6 shrink-0 place-items-center">
          <Icon className={`h-[22px] w-[22px] transition-colors md:h-5 md:w-5 ${isActive ? 'text-primary-foreground' : ''}`} />
        </span>
        <span className="sr-only md:not-sr-only">
          {label}
        </span>
      </LiquidCluster>
    </>
  );
}

export function GlobalNav({
  locale,
  farmId,
  visibleModuleIds,
  labels,
  themeNode,
  farmSelectorNode,
  mobileFarmSelectorNode,
  modeToggleNode,
  userMenuNode,
  notificationNode,
  backHref,
  backLabel,
  hideBottomNav = false,
  hideAssistantButton = false,
  previewBase,
  previewView,
}: GlobalNavProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isMounted, setIsMounted] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);

  useEffect(() => {
    const syncAssistantState = (event: Event) => {
      setIsAssistantOpen((event as CustomEvent<boolean>).detail);
    };
    window.addEventListener('gandeo:assistant-open-state', syncAssistantState);
    return () => window.removeEventListener('gandeo:assistant-open-state', syncAssistantState);
  }, []);

  useEffect(() => {
    // Render the chrome directly under body. This keeps it outside every
    // route transition, transformed page wrapper and nested scroll surface.
    // It is intentionally not wrapped in another fixed/transform container:
    // mobile browsers are more reliable when fixed layers are direct
    // viewport children.
    const frame = window.requestAnimationFrame(() => setIsMounted(true));

    return () => window.cancelAnimationFrame(frame);
  }, []);
  const currentFarm = searchParams.get('farm') || farmId;
  const farmQuery = currentFarm ? `?farm=${currentFarm}` : '';
  const previewHref = (view: 'home' | 'animals' | 'economy' | 'tools' | 'settings') => {
    if (!previewBase) return undefined;
    const params = new URLSearchParams({ view });
    if (currentFarm) params.set('farm', currentFarm);
    return `${previewBase}?${params.toString()}`;
  };

  const AnimalIcon = ({ className }: NavIconProps) => (
    <GandeoCowIcon
      className={className}
      style={{
        width: className?.includes('h-[22px]') ? 22 : 20,
        height: className?.includes('h-[22px]') ? 22 : 20,
      }}
    />
  );

  const navItems: NavItem[] = [
    {
      id: 'home',
      label: labels.home,
      href: previewHref('home') ?? `${localizePath(locale, '/dashboard')}${farmQuery}`,
      icon: Home,
      match: (path: string) => path === localizePath(locale, '/dashboard'),
    },
    {
      id: 'animals',
      label: labels.animals,
      href: previewHref('animals') ?? `${localizePath(locale, '/dashboard/animals')}${farmQuery}`,
      icon: AnimalIcon,
      match: (path: string) => path.startsWith(localizePath(locale, '/dashboard/animals')),
    },
    {
      id: 'economy',
      label: labels.economy,
      href: previewHref('economy') ?? `${localizePath(locale, '/dashboard/economy')}${farmQuery}`,
      icon: EuroCoinIcon,
      match: (path: string) => path.startsWith(localizePath(locale, '/dashboard/economy'))
        || path === localizePath(locale, '/dashboard/closing'),
    },
    {
      id: 'tools',
      label: labels.tools,
      href: previewHref('tools') ?? `${localizePath(locale, '/dashboard/tools')}${farmQuery}`,
      icon: Wrench,
      match: (path: string) => path.startsWith(localizePath(locale, '/dashboard/tools')),
    },
  ];
  const orderedModuleIds = (visibleModuleIds?.length
    ? visibleModuleIds
    : [...DEFAULT_DASHBOARD_MODULE_ORDER]
  ).filter((id, index, moduleIds): id is DashboardModuleId => (
    navItems.some((item) => item.id === id)
      && moduleIds.indexOf(id) === index
  ));
  const visibleNavItems = (orderedModuleIds.length > 0
    ? orderedModuleIds
    : [...DEFAULT_DASHBOARD_MODULE_ORDER]
  ).map((id) => navItems.find((item) => item.id === id)).filter(
    (item): item is NavItem => Boolean(item),
  );
  const dockColumnCount = visibleNavItems.length || navItems.length;
  const toggleAssistant = () => window.dispatchEvent(new CustomEvent('gandeo:toggle-assistant'));
  const preloadAssistant = () => window.dispatchEvent(new CustomEvent('gandeo:preload-assistant'));
  const assistantLabel = isAssistantOpen ? labels.assistantClose : labels.assistant;
  const toolsShortcutItems = [
    {
      key: 'cuaderno',
      label: labels.toolsShortcuts.cuaderno,
      href: `${localizePath(locale, '/dashboard/cuaderno')}${farmQuery}`,
      icon: 'notebook',
    },
    {
      key: 'pastures',
      label: labels.toolsShortcuts.pastures,
      href: `${localizePath(locale, '/dashboard/pastures')}${farmQuery}`,
      icon: 'map',
    },
    {
      key: 'subsidies',
      label: labels.toolsShortcuts.subsidies,
      href: `${localizePath(locale, '/dashboard/subsidies')}${farmQuery}`,
      icon: 'dollar',
    },
  ] as const;
  const economyShortcutItems = [
    {
      key: 'movements',
      label: labels.economyShortcuts.movements,
      href: `${localizePath(locale, '/dashboard/economy')}${farmQuery}#dashboard-economy-movements`,
      icon: 'receipt',
    },
    {
      key: 'feed',
      label: labels.economyShortcuts.feed,
      href: `${localizePath(locale, '/dashboard/economy')}${farmQuery}#dashboard-economy-feed`,
      icon: 'wheat',
    },
    {
      key: 'production-costs',
      label: labels.economyShortcuts.productionCosts,
      href: `${localizePath(locale, '/dashboard/economy/production-costs')}${farmQuery}`,
      icon: 'dollar',
    },
    {
      key: 'closing',
      label: labels.economyShortcuts.closing,
      href: `${localizePath(locale, '/dashboard/closing')}${farmQuery}`,
      icon: 'archive',
    },
    {
      key: 'financial-report',
      label: labels.economyShortcuts.financialReport,
      href: `${localizePath(locale, '/dashboard/economy/accounting')}${farmQuery}`,
      icon: 'receipt',
    },
    {
      key: 'forecast',
      label: labels.economyShortcuts.forecast,
      href: `${localizePath(locale, '/dashboard/economy/forecast')}${farmQuery}`,
      icon: 'chart',
    },
  ] as const;

  const chrome = (
    <>
      {/* Universal Top Header (Logo + Profile + Notifications + Theme) */}
      <header className="gandeo-dashboard-chrome gandeo-dashboard-chrome--top fixed inset-x-0 top-0 z-[60] border-b border-border/70 bg-background/90 backdrop-blur-xl transition-colors" data-dashboard-fixed-chrome>
        <DashboardPageContainer as="div" className="flex items-center justify-between gap-2 py-3 sm:py-4">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {backHref && backLabel ? (
              <DashboardBackLink href={backHref} label={backLabel} variant="header" />
            ) : null}
            <Link
              href={previewHref('home') ?? `${localizePath(locale, '/dashboard')}${farmQuery}`}
              aria-label={labels.dashboardHome}
              className="hidden shrink-0 transition-opacity hover:opacity-80 md:block"
            >
              <GandeoLogo />
            </Link>
            {mobileFarmSelectorNode ? (
              <div className="min-w-0 flex-1 md:hidden">
                {mobileFarmSelectorNode}
              </div>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 md:gap-3">
            {hideBottomNav && !hideAssistantButton ? (
              <button
                type="button"
                data-dashboard-tour-target="gandino"
                aria-label={assistantLabel}
                aria-expanded={isAssistantOpen}
                aria-controls="gandeo-assistant-panel"
                onClick={toggleAssistant}
                className="gandeo-touch-target grid min-h-11 min-w-11 place-items-center rounded-full border border-border bg-card text-primary transition hover:bg-muted md:hidden"
              >
                {isAssistantOpen
                  ? <X className="h-5 w-5" aria-hidden="true" />
                  : <GandinoIcon size={34} aria-hidden="true" />}
              </button>
            ) : null}
            {modeToggleNode}
            {farmSelectorNode}
            <span className="hidden sm:inline-flex">{themeNode}</span>
            {notificationNode}
            {userMenuNode}
          </div>
        </DashboardPageContainer>
      </header>
      {/* Floating Bottom Nav (Liquid Glass) */}
      {!hideBottomNav ? (
        <div className="gandeo-dashboard-chrome gandeo-dashboard-chrome--bottom gandeo-dock fixed inset-x-0 bottom-[var(--dashboard-dock-bottom)] z-[60] flex w-full justify-center px-3 sm:px-4 md:px-6" data-dashboard-fixed-chrome>
          <div className="flex min-w-0 items-center justify-center gap-2">
            <nav data-dashboard-dock
              className="grid grid-cols-4 min-w-0 items-center justify-items-stretch gap-1 h-16 rounded-[2rem] border border-border/70 bg-card/92 px-2 py-1 shadow-[0_8px_30px_rgb(0,0,0,0.16)] backdrop-blur-3xl saturate-150 w-[calc(100vw-6rem)] max-w-[30rem] md:h-auto md:w-[min(calc(100vw-3rem),39rem)] md:max-w-[39rem] md:gap-2 md:px-3 md:py-2"
              style={{ gridTemplateColumns: 'repeat(' + dockColumnCount + ', minmax(0, 1fr))' }}
            >
              {visibleNavItems.map((item) => {
                const isActive = previewBase
                  ? item.id === (previewView === 'settings' ? undefined : previewView)
                  : item.match(pathname);
                const Icon = item.icon;
                const trigger = (
                  <NavigationItemContent Icon={Icon} label={item.label} isActive={isActive} />
                );

                if (!previewBase && item.id === 'tools') {
                  return (
                    <DashboardShortcutMenu
                      key={item.id}
                      menuId="gandeo-tools-shortcuts"
                      tourTarget="tools"
                      href={item.href}
                      label={item.label}
                      isActive={isActive}
                      items={toolsShortcutItems}
                      trigger={trigger}
                    />
                  );
                }

                if (!previewBase && item.id === 'economy') {
                  return (
                    <DashboardShortcutMenu
                      key={item.id}
                      menuId="gandeo-economy-shortcuts"
                      tourTarget="economy"
                      href={item.href}
                      label={item.label}
                      isActive={isActive}
                      items={economyShortcutItems}
                      trigger={trigger}
                    />
                  );
                }

                return (
                  <Link
                    key={item.id}
                    data-dashboard-tour-target={item.id}
                    data-nav-active={isActive ? 'true' : 'false'}
                    href={item.href}
                    prefetch={true}
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    className={`gandeo-motion-nav-item group relative flex h-12 w-full min-w-0 items-center justify-center whitespace-nowrap rounded-full transition-colors active:scale-95 motion-reduce:transform-none motion-reduce:transition-none ${
                      isActive ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {trigger}
                  </Link>
                );
              })}
            </nav>
            {!previewBase ? <button
              data-dashboard-tour-target="gandino"
              type="button"
              aria-label={assistantLabel}
              aria-expanded={isAssistantOpen}
              aria-controls="gandeo-assistant-panel"
              onPointerEnter={preloadAssistant}
              onFocus={preloadAssistant}
              onTouchStart={preloadAssistant}
              onClick={toggleAssistant}
              className="gandeo-touch-target grid h-16 w-16 shrink-0 place-items-center rounded-full border border-border/70 bg-card/92 text-primary shadow-[0_8px_30px_rgb(0,0,0,0.16)] backdrop-blur-3xl transition hover:bg-muted active:scale-95 motion-reduce:transform-none md:hidden"
            >
              {isAssistantOpen
                ? <X className="h-6 w-6" aria-hidden="true" />
                : <GandinoIcon size={42} aria-hidden="true" />}
            </button> : null}
          </div>
        </div>
      ) : null}
    </>
  );

  return (
    <>
      <div data-dashboard-header-spacer aria-hidden="true" className="h-[var(--dashboard-header-height)]" />
      {isMounted && typeof document !== 'undefined'
        ? createPortal(chrome, document.body)
        : null}
    </>
  );
}
