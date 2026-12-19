import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { MonthlyReportButton } from '@/components/dashboard/MonthlyReportButton';
import { OfficialBookDownloadButton } from '@/components/dashboard/OfficialBookDownloadButton';
import { DashboardShell } from '@/components/navigation/DashboardShell';
import { DashboardPageContainer } from '@/components/navigation/DashboardPageContainer';
import { DashboardContextLink } from '@/components/navigation/DashboardContextLink';
import { getCurrentUser } from '@/lib/auth/current-user';
import { resolveCurrentUserCommercialAccess } from '@/lib/billing/commercial-access';
import { getCurrentUserEntitlements } from '@/lib/billing/entitlements';
import {
  ensureCurrentUserProfile,
  getCurrentUserFarms,
  selectCurrentUserFarm,
} from '@/lib/domain/farms/farm.service';
import type { MonthlyClosingTransaction } from '@/lib/domain/reports/monthly-closing.service';
import { getMonthlyClosingForFarm } from '@/lib/domain/reports/monthly-closing.service';
import { getDocumentDetailPath } from '@/lib/domain/documents/document-navigation';
import { normalizeEconomyPeriod } from '@/lib/domain/economy/economy-period';
import { isLocale, type Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import { getIntlLocale } from '@/lib/i18n/intl';
import { getMessages } from '@/lib/i18n/request';
import { resolveDashboardReturnHref } from '@/lib/navigation/dashboard-return';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type ClosingPageProps = {
  params: Promise<{
    locale: string;
  }>;
  searchParams: Promise<{
    farm?: string;
    month?: string;
    year?: string;
    returnTo?: string;
  }>;
};

const statusClass = {
  received: 'bg-warning-muted text-warning ring-warning/30',
  pending_review: 'bg-info/10 text-info ring-info/25',
  confirmed: 'bg-success-muted text-primary ring-accent/25',
  rejected: 'bg-danger-muted text-danger ring-danger/25',
  error: 'bg-danger-muted text-danger ring-danger/25',
};

function formatCurrency(value: number | string | null, currency: string, locale: Locale) {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat(getIntlLocale(locale), {
    style: 'currency',
    currency,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function formatDate(value: string | null, locale: Locale) {
  if (!value) {
    return '-';
  }

  return new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value.length === 10 ? `${value}T00:00:00` : value));
}

function StatCard({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string | number;
  tone?: 'neutral' | 'good' | 'warn';
}) {
  const toneClass = {
    neutral: 'text-foreground',
    good: 'text-primary',
    warn: 'text-warning',
  }[tone];

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <p className="text-sm font-semibold text-muted-foreground">{label}</p>
      <p className={`mt-3 text-3xl font-bold tracking-tight ${toneClass}`}>
        {value}
      </p>
    </div>
  );
}

function TransactionRow({
  transaction,
  labels,
  locale,
}: {
  transaction: MonthlyClosingTransaction;
  labels: ReturnType<typeof getMessages>['dashboard'];
  locale: Locale;
}) {
  return (
    <li className="grid gap-3 rounded-2xl border border-border bg-background/60 p-4 md:grid-cols-[1fr_auto] md:items-center">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-foreground">{transaction.description}</p>
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-bold text-muted-foreground">
            {labels.economy.typeLabels[transaction.type]}
          </span>
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-bold text-muted-foreground">
            {labels.economy.categoryLabels[transaction.category]}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatDate(transaction.date ?? transaction.createdAt, locale)}
          {' · '}
          {transaction.contactName ?? labels.closing.contactFallback}
        </p>
      </div>
      <p
        className={`text-lg font-bold ${
          transaction.type === 'income' ? 'text-primary' : 'text-foreground'
        }`}
      >
        {formatCurrency(transaction.totalAmount, transaction.currency, locale)}
      </p>
    </li>
  );
}

export default async function ClosingPage({
  params,
  searchParams,
}: ClosingPageProps) {
  const { locale: localeParam } = await params;

  if (!isLocale(localeParam)) {
    notFound();
  }

  const locale: Locale = localeParam;
  const messages = getMessages(locale);
  const dashboard = messages.dashboard;
  const labels = dashboard.closing;
  const query = await searchParams;
  const [supabase, user] = await Promise.all([
    createClient(),
    getCurrentUser(),
  ]);
  const closingPath = localizePath(locale, '/dashboard/closing');

  if (!user) {
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(closingPath)}`);
  }

  const [commercialAccess, , farms, entitlements] = await Promise.all([
    resolveCurrentUserCommercialAccess(),
    ensureCurrentUserProfile(),
    getCurrentUserFarms(),
    getCurrentUserEntitlements(),
  ]);

  if (!commercialAccess.allowed) {
    await supabase.auth.signOut();
    redirect(`${localizePath(locale, '/login')}?next=${encodeURIComponent(closingPath)}&error=subscriptionRequired`);
  }
  const currentFarm = selectCurrentUserFarm(farms, query.farm);

  if (query.farm && farms.length > 0 && !currentFarm) {
    redirect(localizePath(locale, '/dashboard/closing'));
  }

  if (!currentFarm) {
    redirect(localizePath(locale, '/dashboard'));
  }

  const sourceParams = new URLSearchParams();
  if (query.farm) sourceParams.set('farm', query.farm);
  if (query.month) sourceParams.set('month', query.month);
  if (query.year) sourceParams.set('year', query.year);
  if (query.returnTo) sourceParams.set('returnTo', query.returnTo);
  const sourceHref = `${localizePath(locale, '/dashboard/closing')}${sourceParams.toString() ? `?${sourceParams.toString()}` : ''}`;

  const period = normalizeEconomyPeriod(query.month, query.year);
  const closing = await getMonthlyClosingForFarm(
    currentFarm.id,
    new Date(period.year, period.month - 1, 15, 12, 0, 0),
  );
  const farmQuery = `?farm=${encodeURIComponent(currentFarm.id)}&month=${period.month}&year=${period.year}`;
  const dashboardPath = `${localizePath(locale, '/dashboard')}${farmQuery}`;
  const returnHref = resolveDashboardReturnHref(query.returnTo, locale, dashboardPath);
  const accountingExportPath = `${localizePath(locale, '/dashboard/exports/accounting')}${farmQuery}`;
  const documentsExportPath = `${localizePath(locale, '/dashboard/exports/documents')}${farmQuery}`;
  const livestockExportPath = `${localizePath(locale, '/dashboard/exports/official-books/livestock')}${farmQuery}`;
  const treatmentsExportPath = `${localizePath(locale, '/dashboard/exports/official-books/treatments')}${farmQuery}`;
  const [year, month] = closing.periodLabel.split('-').map(Number);

  return (
    <DashboardShell locale={locale} farmId={currentFarm.id} userEmail={user.email ?? 'gandeo'} farms={farms} backHref={returnHref} backLabel={labels.back}>

      <DashboardPageContainer className="py-6 md:py-8">
        <section className="mb-6 overflow-hidden rounded-[2rem] border border-border bg-card shadow-sm">
          <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-end md:p-8">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-primary">{labels.eyebrow}</p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">
                {labels.title}
              </h1>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
                {labels.description}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-muted/35 p-4 text-sm">
              <p className="font-semibold text-muted-foreground">{labels.period}</p>
              <p className="mt-1 text-2xl font-bold text-foreground">
                {closing.periodLabel}
              </p>
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard label={labels.documentsReceived} value={closing.documentsCount} />
          <StatCard
            label={labels.pendingDocuments}
            value={closing.pendingDocumentsCount}
            tone={closing.pendingDocumentsCount > 0 ? 'warn' : 'good'}
          />
          <StatCard label={labels.confirmedDocuments} value={closing.confirmedDocumentsCount} />
          <StatCard label={labels.confirmedTransactions} value={closing.confirmedTransactionsCount} />
        </section>

        <section className="mt-4 grid gap-4 md:grid-cols-3">
          <StatCard label={labels.expenses} value={formatCurrency(closing.expenses, 'EUR', locale)} />
          <StatCard label={labels.income} value={formatCurrency(closing.income, 'EUR', locale)} tone="good" />
          <StatCard
            label={labels.balance}
            value={formatCurrency(closing.balance, 'EUR', locale)}
            tone={closing.balance >= 0 ? 'good' : 'warn'}
          />
        </section>

        <section className="mt-6 grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
          <div className="rounded-[1.75rem] border border-border bg-card p-5 shadow-sm">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <h2 className="text-xl font-bold text-foreground">
                  {closing.pendingDocumentsCount > 0 ? labels.pendingTitle : labels.readyTitle}
                </h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  {closing.pendingDocumentsCount > 0 ? labels.pendingText : labels.readyText}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {entitlements.features.monthly_report ? (
                  <MonthlyReportButton
                    farmId={currentFarm.id}
                    reportMonth={month}
                    reportYear={year}
                    locale={locale}
                    label={labels.previewPdf}
                    variant="compact"
                    modalLabels={{
                      previewEyebrow: labels.monthlyReportPreview,
                      title: labels.downloadPdf,
                      cancel: labels.monthlyReportCancel,
                      close: labels.monthlyReportClosePreview,
                      monthLabel: labels.monthlyReportMonthLabel,
                      yearLabel: labels.monthlyReportYearLabel,
                      periodSelector: labels.periodSelector,
                      done: labels.periodPickerDone,
                      saveAndDownload: labels.monthlyReportSaveAndDownload,
                      openInNewTab: labels.monthlyReportOpenInNewTab,
                      previewError: labels.monthlyReportPreviewError,
                      months: labels.months,
                    }}
                  />
                ) : null}
                <Link
                  href={accountingExportPath}
                  className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:opacity-90"
                >
                  {labels.downloadAccounting}
                </Link>
                {entitlements.features.document_zip_export ? (
                  <Link
                    href={documentsExportPath}
                    className="rounded-full border border-border bg-background px-4 py-2 text-sm font-bold text-primary hover:bg-muted"
                  >
                    {labels.downloadDocuments}
                  </Link>
                ) : null}
              </div>
            </div>

            {/* LIBROS OFICIALES */}
            <div className="mt-5 rounded-2xl border border-border bg-muted/35 p-4">
              <h3 className="font-semibold text-foreground text-sm">{labels.officialBooks.title}</h3>
              <p className="mt-1 mb-4 text-xs text-muted-foreground">
                {labels.officialBooks.description}
              </p>
              <div className="flex flex-wrap gap-2">
                <OfficialBookDownloadButton
                  action={livestockExportPath}
                  label={labels.officialBooks.livestock}
                  fallbackFilename={labels.officialBooks.livestockPdf.filename}
                  pendingLabel={labels.officialBooks.downloadPending}
                  errorLabel={labels.officialBooks.downloadError}
                />
                <OfficialBookDownloadButton
                  action={treatmentsExportPath}
                  label={labels.officialBooks.treatments}
                  fallbackFilename={labels.officialBooks.treatmentsPdf.filename}
                  pendingLabel={labels.officialBooks.downloadPending}
                  errorLabel={labels.officialBooks.downloadError}
                />
              </div>
            </div>

            {closing.pendingDocuments.length > 0 ? (
              <ul className="mt-5 space-y-3">
                {closing.pendingDocuments.map((document) => (
                  <li
                    key={document.id}
                    className="rounded-2xl border border-border bg-background/60 p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="font-bold text-foreground">{document.title}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {dashboard.documentModule.typeLabels[document.documentType]}
                          {' · '}
                          {document.supplierName ??
                            document.customerName ??
                            dashboard.documentModule.supplierFallback}
                        </p>
                      </div>
                      <span
                        className={`w-fit rounded-full px-3 py-1 text-xs font-bold ring-1 ${statusClass[document.status]}`}
                      >
                        {dashboard.documentModule.statusLabels[document.status]}
                      </span>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                      <span className="text-muted-foreground">
                        {document.totalAmount
                          ? formatCurrency(document.totalAmount, document.currency, locale)
                          : labels.amountFallback}
                      </span>
                      <DashboardContextLink
                        href={getDocumentDetailPath(locale, document.id, currentFarm.id, sourceHref)}
                        returnTo={sourceHref}
                        className="rounded-full border border-border bg-card px-3 py-1.5 font-bold text-primary hover:bg-muted"
                      >
                        {labels.viewDocument}
                      </DashboardContextLink>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-5 rounded-2xl border border-border bg-background/60 p-4 text-sm font-semibold text-muted-foreground">
                {labels.noPendingDocuments}
              </p>
            )}
          </div>

          <div className="rounded-[1.75rem] border border-border bg-card p-5 shadow-sm">
            <div>
              <h2 className="text-xl font-bold text-foreground">{labels.transactionsTitle}</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                {labels.transactionsText}
              </p>
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-border bg-muted/35 p-4">
                <p className="text-sm font-semibold text-muted-foreground">
                  {labels.withoutDocument}
                </p>
                <p className="mt-2 text-2xl font-bold">
                  {closing.transactionsWithoutDocument.length}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-muted/35 p-4">
                <p className="text-sm font-semibold text-muted-foreground">
                  {labels.otherCategory}
                </p>
                <p className="mt-2 text-2xl font-bold">
                  {closing.uncategorizedTransactions.length}
                </p>
              </div>
            </div>

            {closing.confirmedTransactions.length > 0 ? (
              <ul className="mt-5 space-y-3">
                {closing.confirmedTransactions.map((transaction) => (
                  <TransactionRow
                    key={transaction.id}
                    transaction={transaction}
                    labels={dashboard}
                    locale={locale}
                  />
                ))}
              </ul>
            ) : (
              <p className="mt-5 rounded-2xl border border-border bg-background/60 p-4 text-sm font-semibold text-muted-foreground">
                {labels.noTransactions}
              </p>
            )}
          </div>
        </section>
      </DashboardPageContainer>
    </DashboardShell>
  );
}
