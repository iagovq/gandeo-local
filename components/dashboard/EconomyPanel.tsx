'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Archive,
  CalendarDays,
  FileArchive,
  FileDown,
  Minus,
  Plus,
  ReceiptText,
  Search,
  Tag,
} from 'lucide-react';

import { MonthlyReportButton } from '@/components/dashboard/MonthlyReportButton';
import { PeriodPicker } from '@/components/dashboard/PeriodPicker';
import { CreateTransactionModal } from '@/components/dashboard/CreateTransactionModal';
import { DashboardPagination } from '@/components/dashboard/DashboardPagination';
import { EconomyActionIcon } from '@/components/dashboard/EconomyActionIcon';
import { TransactionActionsMenu } from '@/components/dashboard/TransactionActionsMenu';
import { TransactionAnimalAssignmentMenu } from '@/components/dashboard/TransactionAnimalAssignmentMenu';
import { useFarmAccess } from '@/components/dashboard/FarmAccessContext';
import { DashboardContextLink } from '@/components/navigation/DashboardContextLink';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type { Contact } from '@/lib/domain/contacts/contact.types';
import type {
  Transaction,
  TransactionAnimalLink,
  TransactionCategory,
  TransactionStatus,
} from '@/lib/domain/transactions/transaction.types';
import type { Locale } from '@/lib/i18n/config';
import { formatShortDate } from '@/lib/i18n/date';
import { localizePath } from '@/lib/i18n/navigation';
import type { Messages } from '@/lib/i18n/request';
import {
  getCurrentEconomyPeriod,
  type EconomyPeriod,
} from '@/lib/domain/economy/economy-period';

type EconomyPanelProps = {
  locale: Locale;
  labels: Messages['dashboard']['economy'];
  transactions: Transaction[];
  contacts: Contact[];
  animals: Animal[];
  farmId: string;
  period: EconomyPeriod;
  periodAnimalCount: number;
  transactionAnimalLinks: TransactionAnimalLink[];
  pendingDocuments: Array<{
    id: string;
    title: string;
    totalAmount: string;
    currency: string;
    documentType: string;
  }>;
  transactionMessage?: string;
  showAllTransactions?: boolean;
  canGenerateMonthlyReport?: boolean;
  canExportDocumentsZip?: boolean;
  previewMode?: boolean;
};

const defaultPageSize = 10;

function formatAmount(amount: string | number, currency: string, locale: Locale) {
  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    style: 'currency',
    currency,
  }).format(Number(amount));
}

function formatDate(value: string | null, fallback: string, locale: Locale) {
  if (!value) {
    return fallback;
  }

  return formatShortDate(value, locale, { year: true });
}

function getTransactionTime(transaction: Transaction) {
  return new Date(transaction.date ? `${transaction.date}T00:00:00` : transaction.createdAt).getTime();
}

function getStatusTone(status: TransactionStatus) {
  if (status === 'confirmed') {
    return 'border-primary/20 bg-primary/10 text-primary';
  }

  if (status === 'cancelled' || status === 'rejected') {
    return 'border-danger/20 bg-danger-muted text-danger';
  }

  return 'border-warning/25 bg-warning-muted text-warning';
}

function getTransactionSearchText(
  transaction: Transaction,
  labels: Messages['dashboard']['economy'],
  locale: Locale,
) {
  return [
    transaction.description,
    transaction.contactName,
    labels.typeLabels[transaction.type],
    labels.statusLabels[transaction.status as TransactionStatus],
    labels.categoryLabels[transaction.category as TransactionCategory],
    formatAmount(transaction.totalAmount, transaction.currency, locale),
    transaction.date,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function EconomyPanel({
  locale,
  labels,
  transactions,
  contacts,
  animals,
  farmId,
  period,
  periodAnimalCount,
  transactionAnimalLinks,
  pendingDocuments,
  transactionMessage,
  showAllTransactions = false,
  canGenerateMonthlyReport = true,
  canExportDocumentsZip = true,
  previewMode = false,
}: EconomyPanelProps) {
  const { canEditFarmData, canDeleteFarmData } = useFarmAccess();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const sourceHref = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`;
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const currentPeriod = getCurrentEconomyPeriod();
  const yearOptions = Array.from(
    new Set([
      period.year,
      ...Array.from({ length: 10 }, (_, index) => currentPeriod.year - index),
    ]),
  ).sort((a, b) => b - a);
  const transactionPool = useMemo(
    () => (showAllTransactions ? transactions : transactions.slice(0, defaultPageSize)),
    [showAllTransactions, transactions],
  );
  const periodQuery = new URLSearchParams({
    farm: farmId,
    month: String(period.month),
    year: String(period.year),
  }).toString();
  const farmQuery = `?${periodQuery}`;
  const animalLinksByTransaction = new Map<string, TransactionAnimalLink[]>();

  for (const link of transactionAnimalLinks) {
    const current = animalLinksByTransaction.get(link.transactionId) ?? [];
    current.push(link);
    animalLinksByTransaction.set(link.transactionId, current);
  }

  const totalIncome = transactions
    .filter((t) => t.type === 'income' && t.status === 'confirmed')
    .reduce((acc, t) => acc + Number(t.totalAmount), 0);
  const totalExpenses = transactions
    .filter((t) => t.type === 'expense' && t.status === 'confirmed')
    .reduce((acc, t) => acc + Number(t.totalAmount), 0);
  const balance = totalIncome - totalExpenses;
  const confirmedTransactions = transactions.filter((transaction) => transaction.status === 'confirmed').length;
  const animalCountAtPeriodEnd = periodAnimalCount;
  const filteredTransactions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const sorted = [...transactionPool].sort((a, b) => getTransactionTime(b) - getTransactionTime(a));

    if (!query) {
      return sorted;
    }

    return sorted.filter((transaction) => getTransactionSearchText(transaction, labels, locale).includes(query));
  }, [labels, locale, searchQuery, transactionPool]);
  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pagedTransactions = filteredTransactions.slice(
    (safeCurrentPage - 1) * pageSize,
    safeCurrentPage * pageSize,
  );

  function navigateToPeriod(month: number, year: number) {
    const params = new URLSearchParams(window.location.search);
    params.set('farm', farmId);
    params.set('month', String(month));
    params.set('year', String(year));
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="gandeo-copy-safe w-full space-y-6">
      <section className="gandeo-section gandeo-economy-section space-y-4">
        <div className="gandeo-surface rounded-[2rem] p-3 text-foreground shadow-sm shadow-primary/15 sm:p-5 md:p-7">
          <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
            <div className="grid min-w-0 grid-cols-2 items-center gap-2 sm:flex sm:flex-1 sm:justify-start">
              <span className="min-w-0 flex-1 truncate rounded-full bg-primary-foreground/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] sm:flex-none sm:shrink-0">
                {period.month === currentPeriod.month && period.year === currentPeriod.year
                  ? labels.currentMonth
                  : labels.selectedPeriod}
              </span>
              <div className="min-w-0">
                <PeriodPicker
                  month={period.month}
                  year={period.year}
                  monthOptions={labels.months}
                  yearOptions={yearOptions}
                  labels={{
                    periodSelector: labels.periodSelector,
                    monthSelector: labels.monthSelector,
                    yearSelector: labels.yearSelector,
                    done: labels.periodPickerDone,
                  }}
                  onChange={navigateToPeriod}
                />
              </div>
            </div>
            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-primary-foreground px-3 py-1 text-xs font-bold text-primary sm:ml-auto">
              <span className="h-2 w-2 rounded-full bg-primary" />
              {confirmedTransactions} {(confirmedTransactions === 1 ? labels.movementSingular : labels.movements).toLowerCase()}
            </span>
          </div>

          <div className="mt-8 text-center transition-transform duration-500 hover:scale-[1.02]">
            <p className="text-sm font-semibold text-muted-foreground">{labels.balanceMonth}</p>
            <h2 className="gandeo-numeric mt-2 whitespace-nowrap text-[clamp(2rem,10vw,3.75rem)] font-bold tracking-tight text-foreground">
              {formatAmount(balance.toString(), 'EUR', locale)}
            </h2>
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <BalanceChip
              label={labels.incomeMonth}
              value={formatAmount(totalIncome.toString(), 'EUR', locale)}
              tone="income"
            />
            <BalanceChip
              label={labels.expensesMonth}
              value={formatAmount(totalExpenses.toString(), 'EUR', locale)}
              tone="expense"
            />
            <BalanceChip label={labels.movements} value={confirmedTransactions} />
            <BalanceChip label={labels.animalsAtPeriodEnd} value={animalCountAtPeriodEnd} />
          </div>
        </div>

        <section data-economy-actions className="flex justify-center" aria-labelledby="economy-actions-title">
          <h2 id="economy-actions-title" className="sr-only">{labels.manage}</h2>
          <div className="grid w-full max-w-5xl min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {canEditFarmData ? (
              <div className="min-w-0">
                <CreateTransactionModal locale={locale} farmId={farmId} labels={labels} />
              </div>
            ) : null}

            {canGenerateMonthlyReport ? (
              <div className="min-w-0">
                <MonthlyReportButton
                  farmId={farmId}
                  reportMonth={period.month}
                  reportYear={period.year}
                  locale={locale}
                  label={labels.monthlyReportPdf}
                  modalLabels={{
                    previewEyebrow: labels.monthlyReportPreview,
                    title: labels.monthlyReportPdf,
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
              </div>
            ) : null}

            {!previewMode ? <div className="min-w-0">
              <EconomyActionLink
                href={`${localizePath(locale, '/dashboard')}/exports/accounting${farmQuery}`}
                icon={<FileDown className="h-7 w-7" />}
                label={labels.exportCsv}
                analyticsEvent="accounting_csv_export_click"
              />
            </div> : null}

            {canExportDocumentsZip ? (
              <div className="min-w-0">
                <EconomyActionLink
                  href={`${localizePath(locale, '/dashboard')}/exports/documents${farmQuery}`}
                  icon={<FileArchive className="h-7 w-7" />}
                  label={labels.exportDocumentsZip}
                  analyticsEvent="documents_zip_export_click"
                />
              </div>
            ) : null}

          </div>
        </section>
      </section>

      {transactionMessage === 'transactionCreated' ? (
        <p className="mb-5 rounded-2xl border border-accent/30 bg-success-muted px-4 py-3 text-sm font-medium text-primary">
          {labels.created}
        </p>
      ) : null}
      {transactionMessage === 'animalAllocationSaved' ? (
        <p className="mb-5 rounded-2xl border border-accent/30 bg-success-muted px-4 py-3 text-sm font-medium text-primary">
          {labels.animalAllocationSaved}
        </p>
      ) : null}
      {transactionMessage === 'animalAllocationError' ? (
        <p className="mb-5 rounded-2xl border border-danger/30 bg-danger-muted px-4 py-3 text-sm font-medium text-danger">
          {labels.animalAllocationError}
        </p>
      ) : null}
      {transactionMessage === 'transactionUpdated' ? (
        <p className="mb-5 rounded-2xl border border-accent/30 bg-success-muted px-4 py-3 text-sm font-medium text-primary">
          {labels.updated}
        </p>
      ) : null}
      {transactionMessage === 'transactionDeleted' ? (
        <p className="mb-5 rounded-2xl border border-accent/30 bg-success-muted px-4 py-3 text-sm font-medium text-primary">
          {labels.deleted}
        </p>
      ) : null}
      {transactionMessage === 'transactionUpdateError' || transactionMessage === 'transactionDeleteError' ? (
        <p className="mb-5 rounded-2xl border border-danger/30 bg-danger-muted px-4 py-3 text-sm font-medium text-danger">
          {transactionMessage === 'transactionUpdateError'
            ? labels.updateError
            : labels.deleteError}
        </p>
      ) : null}

      {pendingDocuments.length > 0 ? (
        <div id="movimientos-pendientes" className="gandeo-control-surface scroll-mt-24 mb-5 rounded-2xl border border-warning/35 bg-warning-muted p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">
                {labels.pendingMovementTitle}
              </p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                {labels.pendingMovementText}
              </p>
            </div>
            <span className="w-fit rounded-full bg-card px-3 py-1 text-xs font-semibold text-muted-foreground">
              {pendingDocuments.length}
            </span>
          </div>
          <div className="mt-4 grid gap-2">
            {pendingDocuments.slice(0, 3).map((document) => (
              <DashboardContextLink
                key={document.id}
                href={`${localizePath(locale, '/dashboard')}/documents/${document.id}?farm=${encodeURIComponent(farmId)}&returnTo=${encodeURIComponent(sourceHref)}`}
                returnTo={sourceHref}
                className="flex flex-col gap-2 rounded-2xl border border-border bg-card px-4 py-3 transition-colors hover:border-primary/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="text-sm font-semibold text-foreground">
                  {document.title}
                </span>
                <span className="text-sm font-semibold text-primary">
                  {formatAmount(document.totalAmount, document.currency, locale)}
                </span>
              </DashboardContextLink>
            ))}
          </div>
        </div>
      ) : null}



      <section id="movimientos" className="gandeo-surface scroll-mt-24 rounded-[1.75rem] border border-border bg-card p-4 shadow-sm md:p-5">
        <div className="mb-5 flex flex-col gap-3 px-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{labels.movements}</p>
            <h3 className="mt-1 text-xl font-bold tracking-tight text-foreground">{labels.recent}</h3>
          </div>
          <div className="flex w-full flex-col gap-3 sm:max-w-md">
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                aria-label={labels.searchMovements}
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setCurrentPage(1);
                }}
                placeholder={labels.searchMovements}
                className="h-11 w-full rounded-full border border-border bg-background pl-9 pr-4 text-sm font-medium text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/25"
              />
            </div>
          </div>
        </div>

        {transactionPool.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-10 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-background shadow-sm">
              <Archive className="h-8 w-8 text-muted-foreground/50" />
            </div>
            <p className="mt-4 text-sm font-medium text-muted-foreground">{labels.empty}</p>
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-10 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-background shadow-sm">
              <Search className="h-8 w-8 text-muted-foreground/50" />
            </div>
            <p className="mt-4 text-sm font-medium text-muted-foreground">{labels.noSearchResults}</p>
          </div>
        ) : (
          <>
            <div key={`economy-page-${safeCurrentPage}`} className="gandeo-pagination-page divide-y divide-border overflow-hidden rounded-2xl border border-border bg-background">
              {pagedTransactions.map((transaction) => {
              const isIncome = transaction.type === 'income';
              const transactionTone = isIncome
                ? 'bg-gradient-to-r from-primary/15 via-primary/[0.05] to-card hover:from-primary/20 hover:via-primary/[0.08]'
                : 'bg-gradient-to-r from-danger/15 via-danger/[0.05] to-card hover:from-danger/20 hover:via-danger/[0.08]';
              const linkedAnimals = animalLinksByTransaction.get(transaction.id) ?? [];
              return (
                <div id={`transaction-${transaction.id}`} key={transaction.id} className={`group scroll-mt-24 p-4 transition-colors md:p-5 ${transactionTone}`}>
                  <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-center">
                    <div className="flex min-w-0 items-start gap-4">
                      <div className={`mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ring-1 ring-inset ${isIncome ? 'bg-primary/10 text-primary ring-primary/15' : 'bg-danger-muted text-danger ring-danger/15'}`}>
                        {isIncome ? <Plus className="h-5 w-5" /> : <Minus className="h-5 w-5" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="min-w-0 truncate text-base font-bold text-foreground">
                            {transaction.description}
                          </p>
                          <span className={`rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase ${getStatusTone(transaction.status as TransactionStatus)}`}>
                            {labels.statusLabels[transaction.status as TransactionStatus]}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarDays className="h-3.5 w-3.5" />
                            {formatDate(transaction.date, '-', locale)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Tag className="h-3.5 w-3.5" />
                            {labels.categoryLabels[transaction.category as TransactionCategory]}
                          </span>
                          {transaction.contactName ? (
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <ReceiptText className="h-3.5 w-3.5" />
                              <span className="truncate">{transaction.contactName}</span>
                            </span>
                          ) : null}
                        </div>
                        {linkedAnimals.length > 0 ? (
                          <p className="mt-2 text-xs font-semibold text-primary">
                            {linkedAnimals.length} {linkedAnimals.length === 1 ? labels.animalLinkedSingular : labels.animalsLinkedShort}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-border pt-3 sm:gap-3 lg:self-center lg:justify-end lg:gap-5 lg:border-0 lg:pt-0">
                      {canEditFarmData ? <div className="flex min-w-0 flex-1 items-center justify-start gap-1 sm:flex-none sm:justify-end sm:gap-2">
                        <TransactionAnimalAssignmentMenu
                          locale={locale}
                          farmId={farmId}
                          labels={labels}
                          transaction={transaction}
                          animals={animals}
                          selectedAnimalIds={linkedAnimals.map((link) => link.animalId)}
                          compact
                        />
                        <TransactionActionsMenu
                          locale={locale}
                          farmId={farmId}
                          labels={labels}
                          transaction={transaction}
                          contacts={contacts}
                          canDelete={canDeleteFarmData}
                          compact
                        />
                      </div> : null}
                      <div className="flex shrink-0 items-baseline gap-1.5 text-right sm:min-w-[8.5rem] sm:flex-col sm:items-end sm:gap-0">
                        <p className={`gandeo-numeric whitespace-nowrap text-[clamp(.875rem,4vw,1.125rem)] font-bold tracking-tight md:text-[clamp(1rem,5vw,1.25rem)] ${isIncome ? 'text-primary' : 'text-danger'}`}>
                          {isIncome ? '+' : '-'}{formatAmount(transaction.totalAmount, transaction.currency, locale)}
                        </p>
                        <p className="shrink-0 text-[10px] font-semibold text-muted-foreground sm:mt-1 sm:text-xs">
                          {labels.typeLabels[transaction.type]}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            </div>
            <DashboardPagination
              page={safeCurrentPage}
              totalPages={totalPages}
              labels={labels}
              onPageChange={setCurrentPage}
              summary={labels.showingOf
                .replace('{start}', String((safeCurrentPage - 1) * pageSize + 1))
                .replace('{end}', String(Math.min(safeCurrentPage * pageSize, filteredTransactions.length)))
                .replace('{total}', String(filteredTransactions.length))}
              pageSizeControl={
                <label className="inline-flex items-center gap-2 whitespace-nowrap text-sm text-muted-foreground">
                  <span>{labels.rowsPerPage}</span>
                  <SearchableSelect
                    aria-label={labels.rowsPerPage}
                    value={pageSize}
                    readOnly
                    onValueChange={(value) => {
                      setPageSize(Number(value));
                      setCurrentPage(1);
                    }}
                    className="rounded-md border border-border bg-background px-2 py-1 text-sm outline-none"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={30}>30</option>
                  </SearchableSelect>
                </label>
              }
            />
          </>
        )}
      </section>
    </div>
  );
}

function BalanceChip({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string | number;
  tone?: 'neutral' | 'income' | 'expense';
}) {
  const toneClass = {
    neutral: 'text-foreground',
    income: 'text-primary',
    expense: 'text-danger',
  }[tone];

  return (
    <div className="gandeo-control-surface group min-w-0 flex flex-col items-center justify-center rounded-2xl bg-primary-foreground/10 px-4 py-4 text-center transition-all duration-300 hover:-translate-y-1 hover:bg-primary-foreground/20 hover:shadow-lg hover:shadow-primary-foreground/10 md:px-5 md:py-5">
      <p className="truncate text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground transition-colors group-hover:text-foreground">{label}</p>
      <p className={`gandeo-numeric mt-2 whitespace-nowrap text-[clamp(1.05rem,6vw,1.5rem)] font-bold tracking-tight transition-transform duration-300 group-hover:scale-105 ${toneClass}`}>{value}</p>
    </div>
  );
}

function EconomyActionLink({
  href,
  icon,
  label,
  analyticsEvent,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  analyticsEvent: string;
}) {
  return (
    <Link
      href={href}
      data-analytics-event={analyticsEvent}
      data-analytics-label="economy_panel"
      className="gandeo-surface group/action-card flex h-40 w-full min-w-0 flex-col items-center justify-center gap-4 rounded-[1.5rem] border border-border bg-card p-5 text-center shadow-sm transition duration-200 hover:-translate-y-1 hover:border-primary/50 hover:bg-primary/5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary sm:p-6"
    >
        <EconomyActionIcon large>{icon}</EconomyActionIcon>
      <span className="block max-w-full whitespace-normal break-words px-2 text-center text-base font-bold leading-5 text-foreground sm:text-lg">{label}</span>
    </Link>
  );
}
