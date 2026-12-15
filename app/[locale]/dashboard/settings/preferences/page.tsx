import { notFound, redirect } from 'next/navigation';
import { Globe, Check, Palette, Smartphone } from 'lucide-react';
import { LocalAssistantSettings } from '@/components/dashboard/LocalAssistant';
import { SettingsLayoutWrapper } from '@/components/dashboard/SettingsLayoutWrapper';
import { SettingsNavPositionPicker } from '@/components/dashboard/SettingsNavPositionPicker';
import { HapticPreferencePicker } from '@/components/haptics/HapticPreferencePicker';
import { getCurrentUserFarms, selectCurrentUserFarm } from '@/lib/domain/farms/farm.service';
import { isLocale, locales, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getMessages } from '@/lib/i18n/request';
import { createClient } from '@/lib/supabase/server';
import { LocaleFlag } from '@/components/i18n/LocaleFlag';
import { LocalePreferenceLink } from '@/components/i18n/LocalePreferenceLink';
import { ThemePreferencePicker } from '@/components/theme/ThemePreferencePicker';
import { LiquidSurface } from '@/components/ui/liquid';
import {
  DashboardModulePreferences,
  type DashboardModuleDescriptor,
} from '@/components/dashboard/DashboardModulePreferences';
import { DASHBOARD_MODULE_IDS } from '@/lib/domain/dashboard/dashboard-module.types';
import { normalizeDashboardModulePreference } from '@/lib/domain/dashboard/dashboard-module.rules';
import { getDashboardModulePreferences } from '@/lib/domain/dashboard/dashboard-module.service';

export const dynamic = 'force-dynamic';

type SettingsPreferencesPageProps = {
  params: Promise<{
    locale: string;
  }>;
  searchParams: Promise<{
    farm?: string;
  }>;
};

export default async function SettingsPreferencesPage({
  params,
  searchParams,
}: SettingsPreferencesPageProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const locale: Locale = localeParam;
  const messages = getMessages(locale);
  const dashboard = messages.dashboard;
  const query = await searchParams;
  const farmQuery = query.farm ? `?farm=${encodeURIComponent(query.farm)}` : '';
  
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims) {
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/settings/preferences'))}`);
  }

  const farms = await getCurrentUserFarms();
  const currentFarm = selectCurrentUserFarm(farms, query.farm);
  const moduleLayoutLabels = dashboard.settings.preferences.moduleLayout;
  const moduleDescriptors: DashboardModuleDescriptor[] = DASHBOARD_MODULE_IDS.map((id) => ({
    id,
    name: moduleLayoutLabels.modules[id].name,
    description: moduleLayoutLabels.modules[id].description,
  }));
  const modulePreferences = currentFarm
    ? await getDashboardModulePreferences(currentFarm.id).catch(() => normalizeDashboardModulePreference(null))
    : normalizeDashboardModulePreference(null);

  return (
    <SettingsLayoutWrapper
      locale={locale}
      userEmail={claims.email ?? 'gandeo'}
      farms={farms}
      currentFarm={currentFarm}
      messages={messages}
    >
      <div className="space-y-6">
      {process.env.NEXT_PUBLIC_GANDEO_DESKTOP === '1' && currentFarm && (
        <LocalAssistantSettings key={currentFarm.id} farmId={currentFarm.id} locale={locale} />
      )}
      <section>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          {dashboard.settings.tabs.preferences}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {dashboard.settings.preferences.description}
        </p>
      </section>

      <LiquidSurface className="rounded-3xl border border-border bg-card p-6 shadow-sm" tone="muted" interactive>
        <DashboardModulePreferences
          key={currentFarm?.id ?? 'no-farm'}
          locale={locale}
          farmId={currentFarm?.id}
          farmName={currentFarm?.name}
          modules={moduleDescriptors}
          preferences={modulePreferences}
          labels={moduleLayoutLabels}
        />
      </LiquidSurface>

      <LiquidSurface className="rounded-3xl border border-border bg-card p-6 shadow-sm" tone="muted" interactive>
      <section>
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Globe className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-foreground">
              {dashboard.account.language}
            </h3>
            <p className="text-sm text-muted-foreground">
              {dashboard.settings.preferences.languageDescription}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 mt-6">
          {locales.map((nextLocale) => {
            const isActive = nextLocale === locale;
            
            return (
              <LocalePreferenceLink
                key={nextLocale}
                href={`${localizePath(nextLocale, '/dashboard/settings/preferences')}${farmQuery}`}
                locale={nextLocale}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative overflow-hidden flex flex-col items-center justify-center gap-3 rounded-2xl border p-6 font-semibold transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] ${
                  isActive
                    ? 'border-primary bg-primary/5 text-primary shadow-sm'
                    : 'border-border/60 bg-background hover:border-primary/40 hover:bg-muted/50 text-muted-foreground hover:text-foreground hover:shadow-sm'
                }`}
              >
                <LocaleFlag locale={nextLocale} className="w-14 rounded-md transition-transform group-hover:scale-105" />
                <div className="text-center">
                  <p className="text-sm font-bold">{messages.language[nextLocale]}</p>
                </div>
                {isActive && (
                  <div className="absolute top-4 right-4 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                    <Check className="h-4 w-4" />
                  </div>
                )}
              </LocalePreferenceLink>
            );
          })}
        </div>
      </section>
      </LiquidSurface>

      <LiquidSurface className="rounded-3xl border border-border bg-card p-6 shadow-sm" tone="muted" interactive>
      <section>
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Palette className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-bold text-foreground">
              {dashboard.settings.preferences.appearance}
            </h3>
            <p className="text-sm text-muted-foreground">
              {dashboard.settings.preferences.appearanceDescription}
            </p>
          </div>
        </div>
        <ThemePreferencePicker labels={messages.theme.options} />
        <SettingsNavPositionPicker
          labels={{
            title: dashboard.settings.preferences.settingsNavPosition,
            description: dashboard.settings.preferences.settingsNavPositionDescription,
            left: dashboard.settings.preferences.settingsNavPositionLeft,
            right: dashboard.settings.preferences.settingsNavPositionRight,
          }}
        />
      </section>
      </LiquidSurface>

      <LiquidSurface className="rounded-3xl border border-border bg-card p-6 shadow-sm md:hidden" tone="muted" interactive>
      <section>
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Smartphone className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-bold text-foreground">
              {dashboard.settings.preferences.haptics}
            </h3>
            <p className="text-sm text-muted-foreground">
              {dashboard.settings.preferences.hapticsDescription}
            </p>
          </div>
        </div>
        <HapticPreferencePicker
          labels={{
            enabled: dashboard.settings.preferences.hapticsEnabled,
            disabled: dashboard.settings.preferences.hapticsDisabled,
            enable: dashboard.settings.preferences.enableHaptics,
            disable: dashboard.settings.preferences.disableHaptics,
          }}
        />
      </section>
      </LiquidSurface>
    </div>
    </SettingsLayoutWrapper>
  );
}
