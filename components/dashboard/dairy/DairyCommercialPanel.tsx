'use client';

import { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Plus, Truck } from 'lucide-react';

import {
  createMilkContractAction,
  createMilkDeliveryAction,
  createMilkSettlementAction,
  createSettlementTransactionDraftAction,
  transitionMilkContractAction,
  transitionMilkDeliveryAction,
} from '@/app/dashboard/dairy.actions';
import { DashboardPagination } from '@/components/dashboard/DashboardPagination';
import {
  DairyActionModal,
  DairyStatusBadge,
  formatContractStatus,
  formatDeliveryStatus,
  formatPriceType,
} from '@/components/dashboard/dairy/DairyActionModal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { Contact } from '@/lib/domain/contacts/contact.types';
import { summarizeDairyCommercial } from '@/lib/domain/dairy-core/dairy-core.rules';
import type { DairyCommercialSnapshot } from '@/lib/domain/dairy-core/dairy-core.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type Labels = Messages['dashboard']['dairy'];
type PaginationLabels = Labels['common']['pagination'];
type CommercialModal = 'delivery' | 'settlement' | 'contract' | null;

const field = 'min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25';
const pageSizeOptions = [10, 20, 30];

function Hidden({ farmId, locale }: { farmId: string; locale: Locale }) {
  return <><input type="hidden" name="farmId" value={farmId} /><input type="hidden" name="locale" value={locale} /></>;
}

function Buyers({ contacts }: { contacts: Contact[] }) {
  return <SearchableSelect className={field} name="buyerContactId"><option value="">—</option>{contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name}</option>)}</SearchableSelect>;
}

function Submit({ children }: { children: string }) {
  return <button className="min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground outline-none transition hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary" type="submit">{children}</button>;
}

function formatNum(value: number, locale: Locale, digits = 0) {
  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function PageSizeControl({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className="inline-flex items-center gap-2 whitespace-nowrap text-sm text-muted-foreground">
      <span>{label}</span>
      <SearchableSelect
        aria-label={label}
        value={value}
        readOnly
        onValueChange={(nextValue) => onChange(Number(nextValue))}
        className="rounded-md border border-border bg-background px-2 py-1 text-sm outline-none"
      >
        {pageSizeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
      </SearchableSelect>
    </label>
  );
}

function getPage<T>(items: T[], page: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    totalPages,
    safePage,
    start,
    items: items.slice(start, start + pageSize),
  };
}

function paginationLabels(labels: PaginationLabels) {
  return {
    previous: labels.previous,
    next: labels.next,
    pageOf: labels.pageOf,
  };
}

function SettlementForm({
  farmId,
  locale,
  contacts,
  labels,
}: {
  farmId: string;
  locale: Locale;
  contacts: Contact[];
  labels: Labels;
}) {
  const [baseAmount, setBaseAmount] = useState('');
  const [taxAmount, setTaxAmount] = useState('0');
  const [withholdingAmount, setWithholdingAmount] = useState('0');
  const [totalAmount, setTotalAmount] = useState('');
  const [manualTotal, setManualTotal] = useState(false);

  const recomputeTotal = (nextBase: string, nextTax: string, nextWithholding: string) => {
    if (manualTotal) return;
    const base = Number(nextBase.replace(',', '.'));
    const tax = Number(nextTax.replace(',', '.')) || 0;
    const withholding = Number(nextWithholding.replace(',', '.')) || 0;
    if (Number.isFinite(base) && base >= 0 && nextBase.trim() !== '') {
      const computed = Math.max(0, base + tax - withholding);
      setTotalAmount(computed.toFixed(2));
    }
  };

  return (
    <form action={createMilkSettlementAction} className="grid gap-4">
      <Hidden farmId={farmId} locale={locale} />
      <label className="text-sm font-medium">{labels.commercial.buyer}<Buyers contacts={contacts} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">{labels.commercial.periodStart}<input className={`${field} mt-1`} name="periodStart" type="date" required /></label>
        <label className="text-sm font-medium">{labels.commercial.periodEnd}<input className={`${field} mt-1`} name="periodEnd" type="date" required /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">{labels.commercial.settledLiters}<input className={`${field} mt-1`} name="settledLiters" type="number" min="0.01" step="0.01" required /></label>
        <label className="text-sm font-medium">
          {labels.commercial.baseAmount}
          <input
            className={`${field} mt-1`}
            name="baseAmount"
            type="number"
            min="0"
            step="0.01"
            value={baseAmount}
            onChange={(e) => {
              setBaseAmount(e.target.value);
              recomputeTotal(e.target.value, taxAmount, withholdingAmount);
            }}
            required
          />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-medium">
          {labels.commercial.taxAmount}
          <input
            className={`${field} mt-1`}
            name="taxAmount"
            type="number"
            step="0.01"
            value={taxAmount}
            onChange={(e) => {
              setTaxAmount(e.target.value);
              recomputeTotal(baseAmount, e.target.value, withholdingAmount);
            }}
          />
        </label>
        <label className="text-sm font-medium">
          {labels.commercial.withholdingAmount}
          <input
            className={`${field} mt-1`}
            name="withholdingAmount"
            type="number"
            step="0.01"
            value={withholdingAmount}
            onChange={(e) => {
              setWithholdingAmount(e.target.value);
              recomputeTotal(baseAmount, taxAmount, e.target.value);
            }}
          />
        </label>
        <label className="text-sm font-medium">
          {labels.commercial.totalAmount}
          <input
            className={`${field} mt-1`}
            name="totalAmount"
            type="number"
            min="0"
            step="0.01"
            value={totalAmount}
            onChange={(e) => {
              setManualTotal(true);
              setTotalAmount(e.target.value);
            }}
            required
          />
        </label>
      </div>
      <div className="flex justify-end pt-2">
        <Submit>{labels.common.saveConfirmed}</Submit>
      </div>
    </form>
  );
}

export function DairyCommercialPanel({
  farmId,
  locale,
  snapshot,
  contacts,
  labels,
}: {
  farmId: string;
  locale: Locale;
  snapshot: DairyCommercialSnapshot;
  contacts: Contact[];
  labels: Labels;
}) {
  const gl = locale === 'gl';
  const [activeModal, setActiveModal] = useState<CommercialModal>(null);
  const [deliveryStatusTarget, setDeliveryStatusTarget] = useState<{
    id: string;
    label: string;
    status: 'planned' | 'collected' | 'rejected' | 'cancelled';
  } | null>(null);
  const [contractStatusTarget, setContractStatusTarget] = useState<{
    id: string;
    label: string;
    status: 'draft' | 'active' | 'expired' | 'terminated' | 'cancelled';
  } | null>(null);

  const [deliveryPage, setDeliveryPage] = useState(1);
  const [deliveryPageSize, setDeliveryPageSize] = useState(10);
  const [settlementPage, setSettlementPage] = useState(1);
  const [settlementPageSize, setSettlementPageSize] = useState(10);
  const [contractPage, setContractPage] = useState(1);
  const [contractPageSize, setContractPageSize] = useState(10);

  const summary = useMemo(
    () =>
      summarizeDairyCommercial({
        deliveries: snapshot.deliveries,
        settlements: snapshot.settlements,
        contracts: snapshot.contracts,
      }),
    [snapshot.deliveries, snapshot.settlements, snapshot.contracts],
  );

  const deliveryPagination = getPage(snapshot.deliveries, deliveryPage, deliveryPageSize);
  const settlementPagination = getPage(snapshot.settlements, settlementPage, settlementPageSize);
  const contractPagination = getPage(snapshot.contracts, contractPage, contractPageSize);
  const pagination = labels.common.pagination;

  const reconciliationBalanced = Math.abs(summary.reconciliationDiffLiters) <= 50;

  return (
    <section className="min-w-0 rounded-[1.75rem] border border-border bg-card p-4 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-semibold text-primary">{labels.eyebrow}</p>
          <h2 className="mt-1 text-2xl font-bold">{labels.commercial.title}</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{labels.commercial.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveModal('delivery')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Truck className="h-4 w-4" aria-hidden="true" />
            {labels.commercial.newDelivery}
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('settlement')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <FileSpreadsheet className="h-4 w-4 text-primary" aria-hidden="true" />
            {labels.commercial.newSettlement}
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('contract')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
            {labels.commercial.newContract}
          </button>
        </div>
      </div>

      {/* Competitor-grade Reconciliation & Commercial KPI Strip */}
      <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-border/70 bg-muted/35 p-4">
          <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {gl ? 'Litros recollidos' : 'Litros recogidos'}
          </dt>
          <dd className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            {formatNum(summary.collectedLiters, locale, 0)} L
          </dd>
          <p className="mt-1 text-xs text-muted-foreground">
            {snapshot.deliveries.filter((d) => d.status === 'collected').length}{' '}
            {gl ? 'recollidas confirmadas' : 'recogidas confirmadas'}
          </p>
        </div>

        <div className="rounded-2xl border border-border/70 bg-muted/35 p-4">
          <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {gl ? 'Litros liquidados' : 'Litros liquidados'}
          </dt>
          <dd className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            {formatNum(summary.settledLiters, locale, 0)} L
          </dd>
          <div className="mt-1.5">
            {summary.collectedLiters === 0 && summary.settledLiters === 0 ? (
              <span className="text-xs text-muted-foreground">—</span>
            ) : reconciliationBalanced ? (
              <DairyStatusBadge tone="success">
                {gl ? 'Conciliado con recollidas' : 'Conciliado con recogidas'}
              </DairyStatusBadge>
            ) : (
              <DairyStatusBadge tone="warning">
                {summary.reconciliationDiffLiters > 0 ? '+' : ''}
                {formatNum(summary.reconciliationDiffLiters, locale, 0)} L{' '}
                {summary.reconciliationDiffLiters > 0
                  ? gl ? 'sen liquidar' : 'sin liquidar'
                  : gl ? 'sobre recollido' : 'sobre recogido'}
              </DairyStatusBadge>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-border/70 bg-muted/35 p-4">
          <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {gl ? 'Prezo medio real' : 'Precio medio real'}
          </dt>
          <dd className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            {summary.weightedAvgPricePerLiter === null
              ? '—'
              : `${formatNum(summary.weightedAvgPricePerLiter, locale, 4)} €/L`}
          </dd>
          <p className="mt-1 text-xs text-muted-foreground">
            {gl ? 'Ponderado por litros liquidados' : 'Ponderado por litros liquidados'}
          </p>
        </div>

        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
          <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {gl ? 'Total liquidado' : 'Total liquidado'}
          </dt>
          <dd className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            {formatNum(summary.totalSettledAmount, locale, 2)} €
          </dd>
          <p className="mt-1 text-xs text-muted-foreground">
            {summary.pendingDraftSettlements > 0
              ? `${summary.pendingDraftSettlements} ${gl ? 'pendentes de borrador' : 'pendientes de borrador'}`
              : `${summary.activeContractsCount} ${gl ? 'contratos activos' : 'contratos activos'}`}
          </p>
        </div>
      </dl>

      {snapshot.nextContractExpiry ? (
        <p className="mt-4 rounded-xl border border-warning/30 bg-warning-muted px-4 py-3 text-sm">
          <strong>{labels.commercial.nextExpiry}:</strong> {snapshot.nextContractExpiry}
        </p>
      ) : null}

      {/* Deliveries Table */}
      <div className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">{labels.commercial.deliveriesSectionTitle}</h3>
          <button
            type="button"
            onClick={() => setActiveModal('delivery')}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold text-foreground transition hover:bg-muted"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {labels.commercial.newDelivery}
          </button>
        </div>
        <div key={`dairy-deliveries-page-${deliveryPagination.safePage}-${deliveryPageSize}`} className="gandeo-pagination-page overflow-x-auto rounded-2xl border border-border">
          <table className="w-full min-w-[66rem] text-left text-sm">
            <caption className="sr-only">{labels.commercial.deliveries}</caption>
            <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{labels.commercial.collectedAt}</th>
                <th className="px-4 py-3">{labels.operations.liters}</th>
                <th className="px-4 py-3">{labels.commercial.sourceTanks}</th>
                <th className="px-4 py-3">{labels.commercial.buyer}</th>
                <th className="px-4 py-3">{labels.commercial.receiptNumber}</th>
                <th className="px-4 py-3">{labels.common.status}</th>
                <th className="px-4 py-3">{labels.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {deliveryPagination.items.map((item) => {
                const statusBadge = formatDeliveryStatus(item.status, locale);
                return (
                  <tr className="border-t border-border align-middle" key={item.id}>
                    <td className="px-4 py-3 tabular-nums">{item.collectedAt.slice(0, 16).replace('T', ' ')}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{formatNum(item.liters, locale, 0)} L</td>
                    <td className="px-4 py-3">{item.tankIds.map((tankId) => snapshot.tanks.find((tank) => tank.id === tankId)?.name ?? tankId).join(', ') || '—'}</td>
                    <td className="px-4 py-3">{contacts.find((contact) => contact.id === item.buyerContactId)?.name ?? '—'}</td>
                    <td className="px-4 py-3">{item.receiptNumber ?? '—'}</td>
                    <td className="px-4 py-3">
                      <DairyStatusBadge tone={statusBadge.tone}>{statusBadge.label}</DairyStatusBadge>
                      {item.rejectionReason ? (
                        <span className="mt-1 block max-w-52 break-words text-xs text-muted-foreground">{item.rejectionReason}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      {item.status === 'rejected' || item.status === 'cancelled' ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          {item.status === 'planned' ? (
                            <form action={transitionMilkDeliveryAction}>
                              <Hidden farmId={farmId} locale={locale} />
                              <input name="deliveryId" type="hidden" value={item.id} />
                              <input name="targetStatus" type="hidden" value="collected" />
                              <button
                                className="min-h-10 rounded-xl border border-primary/30 bg-primary/10 px-3 text-xs font-semibold text-primary transition hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                type="submit"
                              >
                                {labels.commercial.markCollected}
                              </button>
                            </form>
                          ) : null}
                          <button
                            type="button"
                            onClick={() =>
                              setDeliveryStatusTarget({
                                id: item.id,
                                label: `${item.collectedAt.slice(0, 10)} · ${formatNum(item.liters, locale, 0)} L`,
                                status: item.status,
                              })
                            }
                            className="min-h-10 rounded-xl border border-border px-3 text-xs font-semibold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            {labels.commercial.changeDeliveryStatus}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {snapshot.deliveries.length === 0 ? <p className="p-4 text-sm text-muted-foreground">{labels.common.empty}</p> : null}
        </div>
        <DashboardPagination
          page={deliveryPagination.safePage}
          totalPages={deliveryPagination.totalPages}
          onPageChange={setDeliveryPage}
          labels={paginationLabels(pagination)}
          summary={pagination.showingOf
            .replace('{start}', String(deliveryPagination.start + 1))
            .replace('{end}', String(Math.min(deliveryPagination.start + deliveryPageSize, snapshot.deliveries.length)))
            .replace('{total}', String(snapshot.deliveries.length))}
          pageSizeControl={<PageSizeControl label={pagination.rowsPerPage} value={deliveryPageSize} onChange={(value) => { setDeliveryPageSize(value); setDeliveryPage(1); }} />}
        />
      </div>

      {/* Settlements Table */}
      <div className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">{labels.commercial.settlementsSectionTitle}</h3>
          <button
            type="button"
            onClick={() => setActiveModal('settlement')}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold text-foreground transition hover:bg-muted"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {labels.commercial.newSettlement}
          </button>
        </div>
        <div key={`dairy-settlements-page-${settlementPagination.safePage}-${settlementPageSize}`} className="gandeo-pagination-page overflow-x-auto rounded-2xl border border-border">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <caption className="sr-only">{labels.commercial.settlements}</caption>
            <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{labels.commercial.periodEnd}</th>
                <th className="px-4 py-3">{labels.commercial.settledLiters}</th>
                <th className="px-4 py-3">{labels.commercial.totalAmount}</th>
                <th className="px-4 py-3">{labels.commercial.effectivePrice}</th>
                <th className="px-4 py-3">{labels.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {settlementPagination.items.map((item) => (
                <tr className="border-t border-border align-middle" key={item.id}>
                  <td className="px-4 py-3 tabular-nums">{item.periodStart} – {item.periodEnd}</td>
                  <td className="px-4 py-3 tabular-nums">{formatNum(item.settledLiters, locale, 0)} L</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{formatNum(item.totalAmount, locale, 2)} €</td>
                  <td className="px-4 py-3 tabular-nums">{formatNum(item.effectivePricePerLiter, locale, 4)} €/L</td>
                  <td className="px-4 py-3">
                    {!item.transactionId ? (
                      <form action={createSettlementTransactionDraftAction}>
                        <Hidden farmId={farmId} locale={locale} />
                        <input type="hidden" name="settlementId" value={item.id} />
                        <button
                          type="submit"
                          className="min-h-10 whitespace-nowrap rounded-xl border border-primary/30 bg-primary/10 px-3 text-xs font-semibold text-primary transition hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          {labels.commercial.createDraftIncome}
                        </button>
                      </form>
                    ) : (
                      <DairyStatusBadge tone="neutral">{labels.common.draft}</DairyStatusBadge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {snapshot.settlements.length === 0 ? <p className="p-4 text-sm text-muted-foreground">{labels.common.empty}</p> : null}
        </div>
        <DashboardPagination
          page={settlementPagination.safePage}
          totalPages={settlementPagination.totalPages}
          onPageChange={setSettlementPage}
          labels={paginationLabels(pagination)}
          summary={pagination.showingOf
            .replace('{start}', String(settlementPagination.start + 1))
            .replace('{end}', String(Math.min(settlementPagination.start + settlementPageSize, snapshot.settlements.length)))
            .replace('{total}', String(snapshot.settlements.length))}
          pageSizeControl={<PageSizeControl label={pagination.rowsPerPage} value={settlementPageSize} onChange={(value) => { setSettlementPageSize(value); setSettlementPage(1); }} />}
        />
      </div>

      {/* Contracts Table */}
      <div className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">{labels.commercial.contractsSectionTitle}</h3>
          <button
            type="button"
            onClick={() => setActiveModal('contract')}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold text-foreground transition hover:bg-muted"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {labels.commercial.newContract}
          </button>
        </div>
        <div key={`dairy-contracts-page-${contractPagination.safePage}-${contractPageSize}`} className="gandeo-pagination-page overflow-x-auto rounded-2xl border border-border">
          <table className="w-full min-w-[56rem] text-left text-sm">
            <caption className="sr-only">{labels.commercial.contracts}</caption>
            <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{labels.commercial.buyer}</th>
                <th className="px-4 py-3">{labels.commercial.validFrom}</th>
                <th className="px-4 py-3">{labels.commercial.validTo}</th>
                <th className="px-4 py-3">{labels.commercial.priceType}</th>
                <th className="px-4 py-3">{labels.common.status}</th>
                <th className="px-4 py-3">{labels.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {contractPagination.items.map((item) => {
                const statusBadge = formatContractStatus(item.status, locale);
                const buyerName = contacts.find((contact) => contact.id === item.buyerContactId)?.name ?? '—';
                return (
                  <tr className="border-t border-border align-middle" key={item.id}>
                    <td className="px-4 py-3 font-medium">{buyerName}</td>
                    <td className="px-4 py-3 tabular-nums">{item.validFrom ?? '—'}</td>
                    <td className="px-4 py-3 tabular-nums">{item.validTo ?? '—'}</td>
                    <td className="px-4 py-3">{formatPriceType(item.priceType, locale)}</td>
                    <td className="px-4 py-3">
                      <DairyStatusBadge tone={statusBadge.tone}>{statusBadge.label}</DairyStatusBadge>
                    </td>
                    <td className="px-4 py-3">
                      {item.status !== 'active' && item.status !== 'draft' ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setContractStatusTarget({
                              id: item.id,
                              label: `${buyerName} (${item.validFrom ?? '—'})`,
                              status: item.status,
                            })
                          }
                          className="min-h-10 rounded-xl border border-border px-3 text-xs font-semibold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          {labels.commercial.changeContractStatus}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {snapshot.contracts.length === 0 ? <p className="p-4 text-sm text-muted-foreground">{labels.common.empty}</p> : null}
        </div>
        <DashboardPagination
          page={contractPagination.safePage}
          totalPages={contractPagination.totalPages}
          onPageChange={setContractPage}
          labels={paginationLabels(pagination)}
          summary={pagination.showingOf
            .replace('{start}', String(contractPagination.start + 1))
            .replace('{end}', String(Math.min(contractPagination.start + contractPageSize, snapshot.contracts.length)))
            .replace('{total}', String(snapshot.contracts.length))}
          pageSizeControl={<PageSizeControl label={pagination.rowsPerPage} value={contractPageSize} onChange={(value) => { setContractPageSize(value); setContractPage(1); }} />}
        />
      </div>

      {/* Modal: Registrar recogida */}
      <DairyActionModal
        open={activeModal === 'delivery'}
        title={labels.commercial.newDelivery}
        onClose={() => setActiveModal(null)}
      >
        <form action={createMilkDeliveryAction} className="grid gap-4 sm:grid-cols-2">
          <Hidden farmId={farmId} locale={locale} />
          <label className="text-sm font-medium">{labels.commercial.collectedAt}<input className={`${field} mt-1`} name="collectedAt" type="datetime-local" required /></label>
          <label className="text-sm font-medium">{labels.operations.liters}<input className={`${field} mt-1`} name="liters" type="number" min="0.01" step="0.01" required /></label>
          <fieldset className="rounded-xl border border-border p-3 sm:col-span-2">
            <legend className="px-1 text-sm font-medium">{labels.commercial.sourceTanks}</legend>
            <div className="mt-1 grid gap-1 sm:grid-cols-2">
              {snapshot.tanks.filter((tank) => tank.status === 'active').map((tank) => (
                <label className="flex min-h-11 items-center gap-2 text-sm" key={tank.id}>
                  <input name="tankIds" type="checkbox" value={tank.id} />
                  {tank.name}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="text-sm font-medium">{labels.commercial.buyer}<Buyers contacts={contacts} /></label>
          <label className="text-sm font-medium">{labels.commercial.receiptNumber}<input className={`${field} mt-1`} name="receiptNumber" /></label>
          <label className="text-sm font-medium">{labels.commercial.operator}<input className={`${field} mt-1`} name="operatorName" /></label>
          <label className="text-sm font-medium">{labels.commercial.tanker}<input className={`${field} mt-1`} name="tankerIdentifier" /></label>
          <label className="text-sm font-medium">{labels.commercial.temperature}<input className={`${field} mt-1`} name="temperatureC" type="number" step="0.1" /></label>
          <label className="text-sm font-medium">
            {labels.operations.inhibitors}
            <SearchableSelect className={`${field} mt-1`} name="inhibitorsStatus" defaultValue="not_tested">
              <option value="not_tested">{gl ? 'Non analizado' : 'No analizado'}</option>
              <option value="negative">Negativo</option>
              <option value="positive">Positivo</option>
              <option value="inconclusive">{gl ? 'Non concluínte' : 'No concluyente'}</option>
            </SearchableSelect>
          </label>
          <label className="text-sm font-medium">{labels.commercial.visualInspection}<input className={`${field} mt-1`} name="visualInspection" /></label>
          <label className="text-sm font-medium">{labels.commercial.cleaningRecord}<input className={`${field} mt-1`} name="cleaningRecord" /></label>
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium"><input name="sampleTaken" type="checkbox" />{labels.commercial.sampleTaken}</label>
          <label className="text-sm font-medium">{labels.commercial.samplerReference}<input className={`${field} mt-1`} name="samplerReference" /></label>
          <div className="flex justify-end pt-2 sm:col-span-2">
            <Submit>{labels.common.add}</Submit>
          </div>
        </form>
      </DairyActionModal>

      {/* Modal: Registrar liquidación */}
      <DairyActionModal
        open={activeModal === 'settlement'}
        title={labels.commercial.newSettlement}
        onClose={() => setActiveModal(null)}
      >
        <SettlementForm farmId={farmId} locale={locale} contacts={contacts} labels={labels} />
      </DairyActionModal>

      {/* Modal: Registrar contrato */}
      <DairyActionModal
        open={activeModal === 'contract'}
        title={labels.commercial.newContract}
        onClose={() => setActiveModal(null)}
      >
        <form action={createMilkContractAction} className="grid gap-4">
          <Hidden farmId={farmId} locale={locale} />
          <label className="text-sm font-medium">{labels.commercial.buyer}<Buyers contacts={contacts} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">{labels.commercial.validFrom}<input className={`${field} mt-1`} name="validFrom" type="date" required /></label>
            <label className="text-sm font-medium">{labels.commercial.validTo}<input className={`${field} mt-1`} name="validTo" type="date" /></label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">
              {labels.commercial.priceType}
              <SearchableSelect className={`${field} mt-1`} name="priceType" defaultValue="fixed">
                <option value="fixed">{gl ? 'Fixo' : 'Fijo'}</option>
                <option value="variable">Variable</option>
                <option value="mixed">Mixto</option>
              </SearchableSelect>
            </label>
            <label className="text-sm font-medium">{labels.commercial.contractedLiters}<input className={`${field} mt-1`} name="contractedLiters" type="number" min="0" step="0.01" /></label>
          </div>
          <label className="text-sm font-medium">{labels.commercial.priceFormula}<textarea className={`${field} mt-1 min-h-24`} name="priceFormula" /></label>
          <div className="flex justify-end pt-2">
            <Submit>{labels.common.add}</Submit>
          </div>
        </form>
      </DairyActionModal>

      {/* Modal: Cambiar estado de recogida */}
      <DairyActionModal
        open={deliveryStatusTarget !== null}
        title={labels.commercial.changeDeliveryStatus}
        description={deliveryStatusTarget?.label}
        onClose={() => setDeliveryStatusTarget(null)}
        maxWidthClass="max-w-lg"
      >
        {deliveryStatusTarget ? (
          <form action={transitionMilkDeliveryAction} className="grid gap-4">
            <Hidden farmId={farmId} locale={locale} />
            <input name="deliveryId" type="hidden" value={deliveryStatusTarget.id} />
            <label className="text-sm font-medium">
              {labels.common.status}
              <SearchableSelect className={`${field} mt-1`} name="targetStatus" defaultValue="rejected" aria-label={labels.common.status}>
                <option value="rejected">{labels.common.rejected}</option>
                <option value="cancelled">{labels.common.cancelled}</option>
              </SearchableSelect>
            </label>
            <label className="text-sm font-medium">
              {labels.operations.reason}
              <input className={`${field} mt-1`} name="reason" placeholder={labels.operations.reason} aria-label={labels.operations.reason} required />
            </label>
            <div className="flex justify-end pt-2">
              <Submit>{labels.commercial.applyStatus}</Submit>
            </div>
          </form>
        ) : null}
      </DairyActionModal>

      {/* Modal: Cambiar estado de contrato */}
      <DairyActionModal
        open={contractStatusTarget !== null}
        title={labels.commercial.changeContractStatus}
        description={contractStatusTarget?.label}
        onClose={() => setContractStatusTarget(null)}
        maxWidthClass="max-w-lg"
      >
        {contractStatusTarget ? (
          <form action={transitionMilkContractAction} className="grid gap-4">
            <Hidden farmId={farmId} locale={locale} />
            <input name="contractId" type="hidden" value={contractStatusTarget.id} />
            <label className="text-sm font-medium">
              {labels.common.status}
              <SearchableSelect
                className={`${field} mt-1`}
                name="targetStatus"
                defaultValue={contractStatusTarget.status === 'active' ? 'terminated' : 'cancelled'}
                aria-label={labels.common.status}
              >
                {contractStatusTarget.status === 'active' ? <option value="terminated">{labels.common.terminated}</option> : null}
                <option value="cancelled">{labels.common.cancelled}</option>
              </SearchableSelect>
            </label>
            <label className="text-sm font-medium">
              {labels.operations.reason}
              <input className={`${field} mt-1`} name="reason" placeholder={labels.operations.reason} aria-label={labels.operations.reason} required />
            </label>
            <div className="flex justify-end pt-2">
              <Submit>{labels.commercial.applyStatus}</Submit>
            </div>
          </form>
        ) : null}
      </DairyActionModal>
    </section>
  );
}
