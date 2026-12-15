import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  MapPin,
  ShieldCheck,
  UsersRound,
} from 'lucide-react';

import { SettingsLayoutWrapper } from '@/components/dashboard/SettingsLayoutWrapper';

import { FarmWorkspaceSwitcher } from '@/components/dashboard/FarmWorkspaceSwitcher';
import { FarmAccessManagementModal } from '@/components/dashboard/FarmAccessManagementModal';
import { FarmEditForm } from '@/components/dashboard/FarmEditForm';
import {
  FarmTrashControls,
  FarmTrashList,
} from '@/components/dashboard/FarmTrashControls';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { getCurrentUserEntitlements } from '@/lib/billing/entitlements';
import {
  ensureCurrentUserProfile,
  getFarmInvitationsForFarm,
  getFarmMembersForFarm,
  getCurrentUserFarms,
  getDeletedFarmsForCurrentUser,
  getFarmWorkspaceOverviews,
  selectCurrentUserFarm,
} from '@/lib/domain/farms/farm.service';
import type { FarmRole, FarmWorkspaceOverview } from '@/lib/domain/farms/farm.types';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getMessages, type Messages } from '@/lib/i18n/request';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type SettingsWorkspacePageProps = {
  params: Promise<{
    locale: string;
  }>;
  searchParams: Promise<{
    farm?: string;
    memberMessage?: string;
    memberError?: string;
    trashMessage?: string;
    trashError?: string;
    farmUpdateMessage?: string;
    farmUpdateError?: string;
    farmProductionMessage?: string;
    farmProductionError?: string;
  }>;
};

function formatCurrency(value: number, locale: Locale) {
  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string | null, locale: Locale) {
  if (!value) {
    return locale === 'gl' ? 'Sen actividade' : 'Sin actividad';
  }

  return new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

function roleTone(role: FarmRole) {
  if (role === 'owner') return 'bg-primary text-primary-foreground';
  if (role === 'admin') return 'bg-accent/15 text-primary';
  if (role === 'member') return 'bg-muted text-foreground';
  return 'bg-background text-muted-foreground';
}

function getInitials(name: string | null, email: string | null) {
  const source = name || email || 'G';
  const parts = source.split(/[ @._-]+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'G';
}

function getUniqueEnabledUsersCount(farmOverviews: FarmWorkspaceOverview[]) {
  const keys = new Set<string>();

  for (const overview of farmOverviews) {
    for (const member of overview.members) {
      keys.add(member.userId || member.email || member.id);
    }
  }

  return keys.size;
}

function WorkspaceMetric({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof Building2;
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="text-2xl font-bold tracking-tight text-foreground">{value}</p>
        </div>
      </div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{detail}</p>
    </div>
  );
}

function FarmAccessCard({
  overview,
  locale,
  currentFarmId,
  labels,
  roleLabels,
  ownedActiveFarmsCount,
  trashLabels,
  editLabels,
  productionLabels,
  canInviteMembers,
}: {
  overview: FarmWorkspaceOverview;
  locale: Locale;
  currentFarmId: string;
  labels: Messages['dashboard']['farmSwitcher'];
  roleLabels: Record<FarmRole, string>;
  ownedActiveFarmsCount: number;
  trashLabels: Messages['dashboard']['farmSwitcher']['trash'];
  editLabels: Messages['dashboard']['farmSwitcher']['edit'];
  productionLabels: Messages['dashboard']['productionProfile'];
  canInviteMembers: boolean;
}) {
  const { farm, members, pendingInvitations, stats } = overview;
  const isCurrent = farm.id === currentFarmId;
  const location = [farm.municipality, farm.province].filter(Boolean).join(', ');
  const dashboardHref = `${localizePath(locale, '/dashboard')}?farm=${farm.id}`;
  const balanceTone = stats.balanceMonth >= 0 ? 'text-primary' : 'text-danger';
  const femaleCountLabel = stats.femalesActive === 1
    ? (locale === 'gl' ? 'femia' : 'hembra')
    : (locale === 'gl' ? 'femias' : 'hembras');
  const maleCountLabel = stats.malesActive === 1 ? 'macho' : 'machos';
  const copy = {
    active: locale === 'gl' ? 'Activa agora' : 'Activa ahora',
    open: locale === 'gl' ? 'Abrir Taboleiro' : 'Abrir Tablón',
    manage: locale === 'gl' ? 'Xestionar acceso' : 'Gestionar acceso',
    rega: 'REGA',
    locationFallback: locale === 'gl' ? 'Localización pendente' : 'Ubicación pendiente',
    lastActivity: locale === 'gl' ? 'Última actividade' : 'Última actividad',
    animals: locale === 'gl' ? 'Animais activos' : 'Animales activos',
    females: locale === 'gl' ? 'Femias' : 'Hembras',
    males: 'Machos',
    documents: 'Documentos',
    pendingDocuments: locale === 'gl' ? 'pendentes' : 'pendientes',
    movements: locale === 'gl' ? 'Movementos' : 'Movimientos',
    monthBalance: locale === 'gl' ? 'Balance mes' : 'Balance mes',
    alerts: locale === 'gl' ? 'Alertas abertas' : 'Alertas abiertas',
    users: locale === 'gl' ? 'Usuarios habilitados' : 'Usuarios habilitados',
    invitations: locale === 'gl' ? 'Invitacións pendentes' : 'Invitaciones pendientes',
    noInvitations: locale === 'gl' ? 'Sen invitacións pendentes' : 'Sin invitaciones pendientes',
    location: locale === 'gl' ? 'Localización' : 'Ubicación',
    activity: locale === 'gl' ? 'Actividade' : 'Actividad',
  };

  return (
    <article className="gandeo-surface gandeo-copy-safe overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition hover:border-primary/35 hover:shadow-md">
      <div className="border-b border-border bg-muted/20 px-5 py-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="min-w-0 break-words text-2xl font-bold tracking-tight text-foreground">
                {farm.name}
              </h3>
              {isCurrent ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {copy.active}
                </span>
              ) : null}
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${roleTone(farm.role)}`}>
                {roleLabels[farm.role] ?? farm.role}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {farm.role === 'owner' || farm.role === 'admin' ? (
              <FarmEditForm
                locale={locale}
                farm={farm}
                labels={editLabels}
                productionSettings={overview.productionSettings}
                productionLabels={productionLabels}
              />
            ) : null}
            <Link
              href={dashboardHref}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground shadow-sm transition hover:opacity-90"
            >
              {copy.open}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <FarmAccessManagementModal
              locale={locale}
              farm={farm}
              labels={labels}
              members={members}
              invitations={pendingInvitations}
              canInviteMembers={canInviteMembers}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-bold text-foreground transition hover:bg-muted"
              triggerLabel={copy.manage}
            />
          </div>
        </div>
      </div>

      <div className="grid gap-5 p-5 xl:grid-cols-[minmax(0,1fr)_390px]">
        <div className="min-w-0 space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{copy.location}</p>
              <p className="mt-2 flex items-start gap-2 text-sm font-semibold leading-5 text-foreground">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="break-words">{location || copy.locationFallback}</span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{copy.rega}</p>
              <p className="mt-2 break-all text-sm font-semibold leading-5 text-foreground">{farm.rega || '-'}</p>
            </div>
            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{copy.activity}</p>
              <p className="mt-2 text-sm font-semibold leading-5 text-foreground">
                {formatDate(overview.lastActivityAt, locale)}
              </p>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{copy.animals}</p>
              <p className="mt-2 text-3xl font-bold text-foreground">{stats.animalsActive}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {stats.femalesActive} {femaleCountLabel} · {stats.malesActive} {maleCountLabel}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{copy.documents}</p>
              <p className="mt-2 text-3xl font-bold text-foreground">{stats.documentsTotal}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {stats.documentsPendingReview} {copy.pendingDocuments} · {stats.documentsConfirmed} OK
              </p>
            </div>
            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{copy.monthBalance}</p>
              <p className={`mt-2 break-words text-3xl font-bold ${balanceTone}`}>{formatCurrency(stats.balanceMonth, locale)}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {stats.transactionsConfirmed}/{stats.transactionsTotal} {copy.movements.toLowerCase()}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{copy.alerts}</p>
              <p className="mt-2 text-3xl font-bold text-foreground">{stats.unresolvedAlerts}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {stats.urgentAlerts} {locale === 'gl' ? 'urxentes' : 'urgentes'}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-background p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-base font-bold text-foreground">{copy.users}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {members.length} {members.length === 1 ? 'usuario' : 'usuarios'}
              </p>
            </div>
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
          </div>
          <div className="mt-4 grid gap-2">
            {members.map((member) => (
              <div key={member.id} className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  {getInitials(member.fullName, member.email)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-foreground">
                    {member.fullName || member.email || 'Usuario'}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {member.email || member.userId}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-bold ${roleTone(member.role)}`}>
                  {roleLabels[member.role] ?? member.role}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 border-t border-border pt-3">
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{copy.invitations}</p>
            {pendingInvitations.length > 0 ? (
              <div className="mt-2 grid gap-2">
                {pendingInvitations.map((invitation) => (
                  <div key={invitation.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2 text-sm">
                    <span className="min-w-0 truncate font-semibold text-foreground">{invitation.email}</span>
                    <span className="shrink-0 text-xs font-bold text-muted-foreground">
                      {roleLabels[invitation.role] ?? invitation.role}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">{copy.noInvitations}</p>
            )}
          </div>
        </div>
      </div>
      <FarmTrashControls
        locale={locale}
        farm={farm}
        ownedActiveFarmsCount={ownedActiveFarmsCount}
        labels={trashLabels}
      />
    </article>
  );
}

export default async function SettingsWorkspacePage({
  params,
  searchParams,
}: SettingsWorkspacePageProps) {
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
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/settings/workspace'))}`);
  }

  if (!(await resolveCurrentUserCommercialAccess()).allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(localizePath(locale, '/dashboard/settings/workspace'))}&error=subscriptionRequired`);
  }

  const [, entitlements, farms] = await Promise.all([
    ensureCurrentUserProfile(),
    getCurrentUserEntitlements(),
    getCurrentUserFarms(),
  ]);
  const currentFarm = selectCurrentUserFarm(farms, query.farm);

  if (query.farm && farms.length > 0 && !currentFarm) {
    redirect(localizePath(locale, '/dashboard/settings/workspace'));
  }

  if (!currentFarm) {
    redirect(localizePath(locale, '/dashboard'));
  }

  const [farmOverviews, deletedFarms] = await Promise.all([
    getFarmWorkspaceOverviews(farms),
    getDeletedFarmsForCurrentUser().catch(() => []),
  ]);
  const currentOverview = farmOverviews.find((overview) => overview.farm.id === currentFarm.id);
  const farmMembers =
    currentOverview?.members ?? (await getFarmMembersForFarm(currentFarm.id).catch(() => []));
  const farmInvitations = currentOverview
    ? [...currentOverview.pendingInvitations]
    : await getFarmInvitationsForFarm(currentFarm.id).catch(() => []);

  const planFeatures = entitlements.features;
  const totalMembers = getUniqueEnabledUsersCount(farmOverviews);
  const totalAnimals = farmOverviews.reduce((sum, overview) => sum + overview.stats.animalsActive, 0);
  const pendingDocuments = farmOverviews.reduce(
    (sum, overview) => sum + overview.stats.documentsPendingReview,
    0,
  );
  const totalPendingInvitations = farmOverviews.reduce(
    (sum, overview) => sum + overview.pendingInvitations.length,
    0,
  );
  const ownedActiveFarmsCount = farms.filter((farm) => farm.role === 'owner').length;
  const overviewCopy = {
    title: locale === 'gl' ? 'Resumo profesional das explotacións' : 'Resumen profesional de explotaciones',
    description:
      locale === 'gl'
        ? 'Consulta nunha soa vista que explotacións tes dispoñibles, quen pode acceder e que datos necesitan atención.'
        : 'Consulta en una sola vista qué explotaciones tienes disponibles, quién puede acceder y qué datos necesitan atención.',
    farmCount: locale === 'gl' ? 'Explotacións' : 'Explotaciones',
    farmCountDetail:
      locale === 'gl' ? 'Espazos de traballo separados por RLS.' : 'Espacios de trabajo separados por RLS.',
    animalCount: locale === 'gl' ? 'Animais activos' : 'Animales activos',
    animalCountDetail:
      locale === 'gl' ? 'Suma das explotacións accesibles.' : 'Suma de las explotaciones accesibles.',
    users: locale === 'gl' ? 'Usuarios habilitados' : 'Usuarios habilitados',
    usersDetail:
      locale === 'gl' ? 'Persoas únicas con acceso ás túas explotacións.' : 'Personas únicas con acceso a tus explotaciones.',
    pending: locale === 'gl' ? 'Pendentes' : 'Pendientes',
    pendingDetail:
      locale === 'gl'
        ? `${pendingDocuments} documentos · ${totalPendingInvitations} ${totalPendingInvitations === 1 ? 'invitación' : 'invitacións'}`
        : `${pendingDocuments} documentos · ${totalPendingInvitations} ${totalPendingInvitations === 1 ? 'invitación' : 'invitaciones'}`,
    sectionEyebrow: locale === 'gl' ? 'Control de acceso e datos' : 'Control de acceso y datos',
    sectionTitle: locale === 'gl' ? 'Explotacións dispoñibles' : 'Explotaciones disponibles',
    sectionText:
      locale === 'gl'
        ? 'Cada bloque mostra o estado operativo e as persoas habilitadas para esa explotación.'
        : 'Cada bloque muestra el estado operativo y las personas habilitadas para esa explotación.',
  };

  return (
    <SettingsLayoutWrapper
      locale={locale}
      userEmail={claims.email ?? 'gandeo'}
      farms={farms}
      currentFarm={currentFarm}
      messages={messages}
    >
      <div className="space-y-8">
        {query.farmUpdateMessage ? (
          <p className="rounded-2xl border border-accent/30 bg-success-muted px-4 py-3 text-sm font-semibold text-primary" role="status">
            {dashboard.farmSwitcher.edit[
              query.farmUpdateMessage as keyof typeof dashboard.farmSwitcher.edit
            ] ?? dashboard.farmSwitcher.edit.farmUpdated}
          </p>
        ) : null}

        {query.farmUpdateError ? (
          <p className="rounded-2xl border border-danger/30 bg-danger-muted px-4 py-3 text-sm font-semibold text-danger" role="alert">
            {dashboard.farmSwitcher.edit[
              query.farmUpdateError as keyof typeof dashboard.farmSwitcher.edit
            ] ?? dashboard.farmSwitcher.edit.farmUpdateFailed}
          </p>
        ) : null}

        {query.farmProductionMessage ? (
          <p className="rounded-2xl border border-accent/30 bg-success-muted px-4 py-3 text-sm font-semibold text-primary" role="status">
            {dashboard.productionProfile.change.success}
          </p>
        ) : null}

        {query.farmProductionError ? (
          <p className="rounded-2xl border border-danger/30 bg-danger-muted px-4 py-3 text-sm font-semibold text-danger" role="alert">
            {dashboard.productionProfile.change[
              query.farmProductionError as keyof typeof dashboard.productionProfile.change
            ] ?? dashboard.productionProfile.change.error}
          </p>
        ) : null}

        {query.trashMessage ? (
          <p className="rounded-2xl border border-accent/30 bg-success-muted px-4 py-3 text-sm font-semibold text-primary">
            {dashboard.farmSwitcher.trash[
              query.trashMessage as keyof typeof dashboard.farmSwitcher.trash
            ] ?? dashboard.farmSwitcher.trash.farmRestored}
          </p>
        ) : null}

        {query.trashError ? (
          <p className="rounded-2xl border border-danger/30 bg-danger-muted px-4 py-3 text-sm font-semibold text-danger">
            {dashboard.farmSwitcher.trash[
              query.trashError as keyof typeof dashboard.farmSwitcher.trash
            ] ?? dashboard.farmSwitcher.trash.trashFailed}
          </p>
        ) : null}

        <section>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            {dashboard.settings.tabs.workspace}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {dashboard.farmSwitcher.description}
          </p>
        </section>

        <section>
          <FarmWorkspaceSwitcher
            locale={locale}
            currentFarm={currentFarm}
            labels={dashboard.farmSwitcher}
            fields={dashboard.fields}
            placeholders={dashboard.placeholders}
            memberMessage={query.memberMessage}
            memberError={query.memberError}
            members={farmMembers}
            invitations={farmInvitations}
            canCreateFarm={entitlements.maxFarms === null || farms.length < entitlements.maxFarms}
            canInviteMembers={planFeatures.farm_invites}
          />
        </section>

        <section className="border-t border-border/60 pt-8">
          <div className="rounded-xl border border-border bg-muted/20 p-5">
            <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
                  {overviewCopy.sectionEyebrow}
                </p>
                <h3 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
                  {overviewCopy.title}
                </h3>
                <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
                  {overviewCopy.description}
                </p>
              </div>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <WorkspaceMetric
                icon={Building2}
                label={overviewCopy.farmCount}
                value={farms.length}
                detail={overviewCopy.farmCountDetail}
              />
              <WorkspaceMetric
                icon={ClipboardList}
                label={overviewCopy.animalCount}
                value={totalAnimals}
                detail={overviewCopy.animalCountDetail}
              />
              <WorkspaceMetric
                icon={UsersRound}
                label={overviewCopy.users}
                value={totalMembers}
                detail={overviewCopy.usersDetail}
              />
              <WorkspaceMetric
                icon={pendingDocuments > 0 || totalPendingInvitations > 0 ? AlertTriangle : CheckCircle2}
                label={overviewCopy.pending}
                value={pendingDocuments + totalPendingInvitations}
                detail={overviewCopy.pendingDetail}
              />
            </div>
          </div>

          <div className="mt-8">
            <div className="mb-4 flex flex-col gap-1">
              <h3 className="text-xl font-bold tracking-tight text-foreground">
                {overviewCopy.sectionTitle}
              </h3>
              <p className="text-sm text-muted-foreground">{overviewCopy.sectionText}</p>
            </div>
            <div className="grid gap-4">
              {farmOverviews.map((overview) => (
                <FarmAccessCard
                  key={overview.farm.id}
                  overview={overview}
                  locale={locale}
                  currentFarmId={currentFarm.id}
                  labels={dashboard.farmSwitcher}
                  roleLabels={dashboard.farmSwitcher.roleLabels}
                  ownedActiveFarmsCount={ownedActiveFarmsCount}
                  trashLabels={dashboard.farmSwitcher.trash}
                  editLabels={dashboard.farmSwitcher.edit}
                  productionLabels={dashboard.productionProfile}
                  canInviteMembers={planFeatures.farm_invites}
                />
              ))}
            </div>
          </div>
        </section>

        <FarmTrashList
          locale={locale}
          deletedFarms={deletedFarms}
          labels={dashboard.farmSwitcher.trash}
        />
      </div>
    </SettingsLayoutWrapper>
  );
}
