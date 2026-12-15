import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { SettingsLayoutWrapper } from '@/components/dashboard/SettingsLayoutWrapper';
import { DeveloperSettingsPanel } from '@/components/dashboard/DeveloperSettingsPanel';
import { getCurrentUserEntitlements } from '@/lib/billing/entitlements';
import {
  ensureCurrentUserProfile,
  getCurrentUserFarms,
  selectCurrentUserFarm,
} from '@/lib/domain/farms/farm.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getMessages } from '@/lib/i18n/request';
import { createClient } from '@/lib/supabase/server';
import { getFarmCapabilities } from '@/lib/domain/farms/farm-permissions';
import { MCP_DESKTOP, MCP_ENDPOINT, MCP_DOCS_URL } from '@/lib/mcp/mcp-agent-docs';

export const dynamic = 'force-dynamic';

type DeveloperSettingsPageProps = {
  params: Promise<{
    locale: string;
  }>;
  searchParams: Promise<{
    farm?: string;
  }>;
};

export default async function DeveloperSettingsPage({
  params,
  searchParams,
}: DeveloperSettingsPageProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const locale: Locale = localeParam;
  const messages = getMessages(locale);
  const dashboard = messages.dashboard;
  const query = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims) {
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/settings/developer'))}`);
  }

  const [, entitlements, farms] = await Promise.all([
    ensureCurrentUserProfile(),
    getCurrentUserEntitlements(),
    getCurrentUserFarms(),
  ]);
  const currentFarm = selectCurrentUserFarm(farms, query.farm);

  if (query.farm && farms.length > 0 && !currentFarm) {
    redirect(localizePath(locale, '/dashboard/settings/developer'));
  }

  if (!currentFarm) {
    redirect(localizePath(locale, '/dashboard'));
  }

  const planFeatures = entitlements.features;
  // Las claves pertenecen a la cuenta, pero cada una conserva el alcance de una explotación.
  const { data: apiKeys } = await supabase
    .from('api_keys')
    .select('id,name,farm_id,access_level,created_at,last_used_at,farms!inner(name)')
    .eq('user_id', claims.sub)
    .order('created_at', { ascending: false });

  const apiKeysWithFarmName = (apiKeys ?? []).map((key) => {
    const farmRelation = key.farms as unknown as { name: string } | Array<{ name: string }> | null;
    return {
      ...key,
      farm_name: Array.isArray(farmRelation) ? farmRelation[0]?.name ?? '' : farmRelation?.name ?? '',
    };
  });

  return (
    <SettingsLayoutWrapper
      locale={locale}
      userEmail={claims.email ?? 'gandeo'}
      farms={farms}
      currentFarm={currentFarm}
      messages={messages}
    >
      <div className="space-y-6">
        <section>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {dashboard.settings.tabs.developer}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {locale === 'es' 
              ? 'Conecta agentes de IA y aplicaciones externas usando el protocolo Model Context Protocol (MCP).' 
              : 'Conecta axentes de IA e aplicacións externas usando o protocolo Model Context Protocol (MCP).'}
          </p>
          {MCP_DESKTOP ? <div className="mt-3 space-y-2 rounded-xl border border-border p-4 text-sm">
            <strong>Gandeo Local</strong>
            <p>{locale === 'gl' ? 'Mantén aberta a explotación. Só funciona con clientes deste equipo. Usa unha clave local e non a envíes a Cloud.' : 'Mantén abierta la explotación. Solo funciona con clientes de este equipo. Usa una clave local y no la envíes a Cloud.'}</p>
            <code className="break-all">{MCP_ENDPOINT}</code>
          </div> : <Link
            href={MCP_DOCS_URL}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex text-sm font-semibold text-primary hover:underline"
          >
            {locale === 'es' ? 'Leer la documentación para agentes →' : 'Ler a documentación para axentes →'}
          </Link>}
        </section>

        <section>
          <DeveloperSettingsPanel 
            locale={locale}
            farmId={currentFarm.id}
            farms={farms.map((farm) => {
              const farmCapabilities = getFarmCapabilities(farm.role);
              return {
                id: farm.id,
                name: farm.name,
                canCreateReadMcpKey: farmCapabilities.canCreateReadMcpKey,
                canCreateWriteMcpKey: farmCapabilities.canCreateWriteMcpKey,
              };
            })}
            apiKeys={apiKeysWithFarmName}
            canUseMcp={planFeatures.mcp_api}
            labels={dashboard.settings.developerPanel}
          />
        </section>
      </div>
    </SettingsLayoutWrapper>
  );
}
