import { notFound, redirect } from 'next/navigation';
import { FinancialStatementsPanel } from '@/components/dashboard/finance/FinancialStatementsPanel';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { DashboardShell } from '@/components/navigation/DashboardShell';
import { assertCurrentUserFeature } from '@/lib/billing/entitlements';
import { getAccountingEntitiesForCurrentUser } from '@/lib/domain/accounting/accounting-entity.service';
import { getFinancialReadModel } from '@/lib/domain/accounting/reports/financial-read-model.service';
import { getCurrentUserFarms, selectCurrentUserFarm } from '@/lib/domain/farms/farm.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getMessages } from '@/lib/i18n/request';
import { createClient } from '@/lib/supabase/server';
import { initializeAccounting } from './actions';

export const dynamic = 'force-dynamic';

export default async function AccountingPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ farm?: string }> }) {
  const { locale: rawLocale } = await params;
  if (!isLocale(rawLocale)) notFound();
  const locale: Locale = rawLocale;
  const copy = getMessages(locale).dashboard.professionalFinance;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/economy/accounting'))}`);
  await assertCurrentUserFeature('professional_finance');
  const farms = await getCurrentUserFarms();
  const query = await searchParams;
  const farm = selectCurrentUserFarm(farms, query.farm);
  if (!farm) redirect(localizePath(locale, '/dashboard'));
  const entities = await getAccountingEntitiesForCurrentUser();
  const entity = entities.find((candidate) => candidate.accounting_entity_farms?.some((link: { farm_id: string }) => link.farm_id === farm.id));
  const year = new Date().getFullYear();
  const model = entity ? await getFinancialReadModel({ accountingEntityId: entity.id, from: `${year}-01-01`, to: `${year}-12-31`, farmIds: [farm.id] }) : null;
  if (model && entity) model.entityName = entity.legal_name;
  return (
    <DashboardShell locale={locale} farmId={farm.id} userEmail={data.claims.email ?? 'gandeo'} farms={farms}>
      <DashboardPageContainer className="py-6 md:py-8">
        <div className="mb-8"><p className="text-sm font-semibold text-primary">{copy.eyebrow}</p><h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">{copy.title}</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">{copy.description}</p></div>
        {model ? <FinancialStatementsPanel model={model} locale={locale} copy={copy} /> : (
          <section className="max-w-2xl rounded-[1.75rem] border border-border bg-card p-6 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-primary">01 · {copy.setup.eyebrow}</p>
            <h2 className="mt-2 text-2xl font-bold">{copy.setup.title}</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{copy.setup.description}</p>
            <form action={initializeAccounting} className="mt-6 grid gap-4">
              <input type="hidden" name="locale" value={locale} /><input type="hidden" name="farmId" value={farm.id} />
              <label className="grid gap-2 text-sm font-semibold">{copy.setup.legalName}<input name="legalName" required minLength={2} defaultValue={farm.name} className="h-11 rounded-xl border border-border bg-background px-3 font-normal" /></label>
              <label className="grid gap-2 text-sm font-semibold">{copy.setup.taxIdentifier} <span className="font-normal text-muted-foreground">({copy.setup.optional})</span><input name="taxIdentifier" className="h-11 rounded-xl border border-border bg-background px-3 font-normal" /></label>
              <button className="mt-2 w-fit rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground">{copy.setup.submit}</button>
            </form>
          </section>
        )}
      </DashboardPageContainer>
    </DashboardShell>
  );
}
