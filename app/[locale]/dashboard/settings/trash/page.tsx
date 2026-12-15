import { notFound, redirect } from 'next/navigation';
import { CheckCircle2, Trash2 } from 'lucide-react';

import { AnimalTrashPanel } from '@/components/dashboard/AnimalTrashPanel';
import { DocumentTrashPanel } from '@/components/dashboard/DocumentTrashPanel';
import { FarmTrashList } from '@/components/dashboard/FarmTrashControls';
import { SettingsLayoutWrapper } from '@/components/dashboard/SettingsLayoutWrapper';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { getCurrentUserFarms, getDeletedFarmsForCurrentUser, selectCurrentUserFarm } from '@/lib/domain/farms/farm.service';
import { getFarmCapabilities } from '@/lib/domain/farms/farm-permissions';
import { getTrashedAnimalsForFarm } from '@/lib/domain/animals/animal.service';
import { getTrashedDocumentsForFarm } from '@/lib/domain/documents/document.service';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getMessages } from '@/lib/i18n/request';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type TrashPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    farm?: string;
    trashMessage?: string;
    trashError?: string;
  }>;
};

export default async function TrashPage({ params, searchParams }: TrashPageProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const locale: Locale = localeParam;
  const messages = getMessages(locale);
  const dashboard = messages.dashboard;
  const labels = dashboard.settings.trash;
  const query = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims) {
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/settings/trash'))}`);
  }

  if (!(await resolveCurrentUserCommercialAccess()).allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/settings/trash'))}&error=subscriptionRequired`);
  }

  const farms = await getCurrentUserFarms();
  const currentFarm = selectCurrentUserFarm(farms, query.farm);

  if (query.farm && farms.length > 0 && !currentFarm) {
    redirect(localizePath(locale, '/dashboard/settings/trash'));
  }

  if (!currentFarm) {
    redirect(localizePath(locale, '/dashboard'));
  }

  const [trashedAnimals, trashedDocuments, deletedFarms] = await Promise.all([
    getTrashedAnimalsForFarm(currentFarm.id).catch(() => []),
    getTrashedDocumentsForFarm(currentFarm.id).catch(() => []),
    getDeletedFarmsForCurrentUser().catch(() => []),
  ]);
  const canManageTrash = getFarmCapabilities(currentFarm.role).canDeleteFarmData;
  const totalItems = trashedAnimals.length + trashedDocuments.length + deletedFarms.length;

  return (
    <SettingsLayoutWrapper
      locale={locale}
      userEmail={claims.email ?? 'gandeo'}
      farms={farms}
      currentFarm={currentFarm}
      messages={messages}
    >
      <div className="space-y-6">
        {query.trashMessage ? (
          <p className="rounded-2xl border border-accent/30 bg-success-muted px-4 py-3 text-sm font-semibold text-primary" role="status">
            {query.trashMessage === 'animalRestored'
              ? labels.animalRestored
              : query.trashMessage === 'documentRestored'
                ? dashboard.documentModule.restored
                : query.trashMessage === 'farmRestored'
                  ? dashboard.farmSwitcher.trash.farmRestored
                  : labels.animalRestored}
          </p>
        ) : null}

        {query.trashError ? (
          <p className="rounded-2xl border border-danger/30 bg-danger-muted px-4 py-3 text-sm font-semibold text-danger" role="alert">
            {labels[query.trashError as keyof typeof labels] ?? labels.restoreFailed}
          </p>
        ) : null}

        <header>
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-warning-muted text-warning">
              <Trash2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{labels.eyebrow}</p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">{labels.title}</h1>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{labels.description}</p>
            </div>
          </div>
        </header>

        <section className="rounded-2xl border border-border bg-muted/20 p-4" aria-label={labels.title}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-foreground">{labels.currentFarm.replace('{farm}', currentFarm.name)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {totalItems > 0 ? `${totalItems} ${locale === 'gl' ? 'elementos recuperables' : 'elementos recuperables'}` : labels.empty}
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full bg-success-muted px-3 py-2 text-xs font-bold text-primary">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {labels.eyebrow}
            </div>
          </div>
        </section>

        <div className="space-y-5">
          <AnimalTrashPanel locale={locale} farmId={currentFarm.id} animals={trashedAnimals} labels={labels} />
          <DocumentTrashPanel
            locale={locale}
            farmId={currentFarm.id}
            documents={trashedDocuments}
            labels={dashboard.documentModule.trash}
            canManageTrash={canManageTrash}
            returnToTrash
          />
          <FarmTrashList
            locale={locale}
            deletedFarms={deletedFarms}
            labels={dashboard.farmSwitcher.trash}
            returnToTrash
          />
          {totalItems === 0 ? (
            <section className="rounded-[1.75rem] border border-dashed border-border bg-muted/20 p-8 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-foreground">{labels.empty}</p>
            </section>
          ) : null}
        </div>
      </div>
    </SettingsLayoutWrapper>
  );
}
