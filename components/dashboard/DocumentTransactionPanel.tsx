"use client";

import { useState } from 'react';

import { createTransactionFromDocumentAction } from '@/app/dashboard/actions';
import { ModalPortal } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { LiquidPill, LiquidSurface } from '@/components/ui/liquid';
import {
  transactionCategories,
  transactionTypes,
  type TransactionCategory,
  type TransactionStatus,
  type TransactionType,
} from '@/lib/domain/transactions/transaction.types';
import type { Locale } from '@/lib/i18n/config';
import { getTodayInputValue } from '@/lib/i18n/date';
import type { Messages } from '@/lib/i18n/request';
import { useFarmAccess } from '@/components/dashboard/FarmAccessContext';

type TransactionDefaults = {
  documentId: string;
  isConfirmed: boolean;
  type: TransactionType;
  date: string | null;
  description: string;
  category: TransactionCategory;
  contactName: string | null;
  baseAmount: string | null;
  taxAmount: string | null;
  taxPercentage: number | null;
  totalAmount: string;
  currency: string;
} | null;

type LinkedTransaction = {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  date: string | null;
  description: string;
  category: TransactionCategory;
  contactName: string | null;
  totalAmount: string;
  currency: string;
} | null;

type DocumentTransactionPanelProps = {
  locale: Locale;
  documentId: string;
  farmId: string;
  labels: Messages['dashboard']['economy'];
  flowLabels?: Messages['documentFlow'];
  defaults: TransactionDefaults;
  transaction: LinkedTransaction;
  transactionMessage?: string;
  transactionError?: string;
};

function formatAmount(amount: string, currency: string, locale: Locale) {
  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    style: 'currency',
    currency,
  }).format(Number(amount));
}

export function DocumentTransactionPanel({
  locale,
  documentId,
  farmId,
  labels,
  flowLabels,
  defaults,
  transaction,
  transactionMessage,
  transactionError,
}: DocumentTransactionPanelProps) {
  const { canEditFarmData } = useFarmAccess();
  const [dismissedMovementReview, setDismissedMovementReview] = useState(false);

  if (!defaults?.isConfirmed && !transaction) {
    return null;
  }
  if (!canEditFarmData && !transaction) {
    return null;
  }

  const isPendingMovement = Boolean(defaults?.isConfirmed && !transaction);
  const shouldOpenMovementReview = isPendingMovement && !dismissedMovementReview;

  const panel = (
    <section
      id="document-economic-movement"
      className={`rounded-[1.25rem] border p-5 shadow-sm dark:shadow-none md:p-6 ${
        !transaction
          ? 'border-primary/30 bg-card ring-4 ring-primary/8'
          : 'border-border bg-card'
      }`}
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <LiquidPill tone={transaction ? 'success' : 'primary'} className="px-3 py-1 text-sm font-semibold">
            {labels.title}
          </LiquidPill>
          {!transaction && flowLabels ? (
              <LiquidPill tone="primary" className="px-3 py-1 text-xs font-bold">
                {flowLabels.pending}
              </LiquidPill>
          ) : null}
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          {transaction ? labels.linked : labels.wizardTitle}
        </h2>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          {transaction ? labels.wizardDoneText : labels.wizardText}
        </p>
      </div>

      {transactionMessage === 'transactionCreated' ? (
        <p className="mt-5 rounded-md border border-accent/30 bg-success-muted px-3 py-2 text-sm text-primary">
          {labels.created}
        </p>
      ) : null}

      {transactionError ? (
        <p className="mt-5 rounded-md border border-danger/30 bg-danger-muted px-3 py-2 text-sm text-danger">
          {{
            transactionDuplicate: labels.alreadyLinked,
            documentNotConfirmed: labels.documentNotConfirmed,
            invalidDocumentAmount: labels.invalidDocumentAmount,
            permissionDenied: labels.permissionDenied,
            contactCreateError: labels.contactCreateError,
            reviewBeforeSave: labels.reviewBeforeSave,
            transactionCreateError: labels.createError,
          }[transactionError] ?? labels.createError}
        </p>
      ) : null}

      {transaction ? (
        <div className="mt-5 rounded-2xl border border-border bg-muted p-4">
          <p className="text-sm font-semibold text-primary">{labels.linked}</p>
          <p className="mt-2 font-semibold text-foreground">
            {transaction.description}
          </p>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{labels.type}</dt>
              <dd className="font-medium text-foreground">
                {labels.typeLabels[transaction.type]}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{labels.category}</dt>
              <dd className="font-medium text-foreground">
                {labels.categoryLabels[transaction.category]}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{labels.contact}</dt>
              <dd className="font-medium text-foreground">
                {transaction.contactName || '-'}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{labels.amount}</dt>
              <dd className="font-medium text-foreground">
                {formatAmount(transaction.totalAmount, transaction.currency, locale)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{labels.status}</dt>
              <dd className="font-medium text-foreground">
                {labels.statusLabels[transaction.status]}
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <LiquidSurface className="mt-5 rounded-[1.25rem] border-primary/20 bg-accent/10 p-4 md:p-5">
        <form
          action={createTransactionFromDocumentAction}
          className="grid gap-4"
        >
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="documentId" value={documentId} />
          <input type="hidden" name="farmId" value={farmId} />

          <p className="text-sm font-medium text-muted-foreground">
            {labels.reviewBeforeSave}
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
                {labels.type}
              </span>
              <SearchableSelect
                name="type"
                defaultValue={defaults?.type ?? 'expense'}
                className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
              >
                {transactionTypes.map((type) => (
                  <option key={type} value={type}>
                    {labels.typeLabels[type]}
                  </option>
                ))}
              </SearchableSelect>
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
                {labels.category}
              </span>
              <SearchableSelect
                name="category"
                defaultValue={defaults?.category ?? 'other'}
                className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
              >
                {transactionCategories.map((category) => (
                  <option key={category} value={category}>
                    {labels.categoryLabels[category]}
                  </option>
                ))}
              </SearchableSelect>
            </label>
          </div>

          <label className="block">
            <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
              {labels.description}
            </span>
            <input
              required
              name="description"
              defaultValue={defaults?.description ?? ''}
              className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
                {labels.contact}
              </span>
              <input
                name="contactName"
                defaultValue={defaults?.contactName ?? ''}
                className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
                {labels.date}
              </span>
              <input
                type="date"
                name="date"
                defaultValue={defaults?.date ?? getTodayInputValue()}
                className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
              />
            </label>
          </div>

          <div className="mb-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
                {labels.baseAmount}
              </span>
              <input
                inputMode="decimal"
                name="baseAmount"
                defaultValue={defaults?.baseAmount ?? ''}
                className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
              />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="block">
                <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
                  {labels.taxPercentage}
                </span>
                <input
                  inputMode="decimal"
                  name="taxPercentage"
                  defaultValue={defaults?.taxPercentage ?? ''}
                  className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
                />
              </label>
              <label className="block">
                <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
                  {labels.taxAmount}
                </span>
                <input
                  inputMode="decimal"
                  name="taxAmount"
                  defaultValue={defaults?.taxAmount ?? ''}
                  className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
                />
              </label>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_0.45fr]">
            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
                {labels.amount}
              </span>
              <input
                required
                inputMode="decimal"
                name="totalAmount"
                defaultValue={defaults?.totalAmount ?? ''}
                className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
                {labels.currency}
              </span>
              <input
                name="currency"
                defaultValue={defaults?.currency ?? 'EUR'}
                maxLength={3}
                className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm uppercase text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-2 block text-xs font-semibold uppercase text-muted-foreground">
              {labels.notes}
            </span>
            <textarea
              name="notes"
              rows={3}
              className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
            />
          </label>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              data-analytics-event="document_transaction_create_click"
              data-analytics-label="document_detail"
              className="h-12 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground transition-colors hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
            >
              {labels.acceptAndSave}
            </button>
            <button
              type="button"
              onClick={() => setDismissedMovementReview(true)}
              className="h-12 rounded-full border border-border bg-card px-6 text-sm font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
            >
              {labels.skipDocumentMovement}
            </button>
          </div>
        </form>
        </LiquidSurface>
      )}
    </section>
  );

  if (shouldOpenMovementReview) {
    return (
      <ModalPortal>
        <div
          role="dialog"
          aria-modal="true"
          aria-label={labels.wizardTitle}
          className="fixed inset-0 z-[120] overflow-y-auto bg-background/88 px-4 py-5 backdrop-blur-md md:py-8"
          onClick={() => setDismissedMovementReview(true)}
        >
          <div className="mx-auto max-w-5xl" onClick={(event) => event.stopPropagation()}>
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                onClick={() => setDismissedMovementReview(true)}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted"
                aria-label={labels.closeMovementReview}
              >
                <CloseIcon />
                {labels.closeMovementReview}
              </button>
            </div>
            {panel}
          </div>
        </div>
      </ModalPortal>
    );
  }

  return panel;
}

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}
