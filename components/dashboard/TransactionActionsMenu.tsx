'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { X } from 'lucide-react';
import { updateTransactionAction, generateInvoicePdfAction } from '@/app/dashboard/actions';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { DeleteTransactionForm } from '@/components/dashboard/DeleteTransactionForm';
import type { Contact } from '@/lib/domain/contacts/contact.types';
import type { Transaction } from '@/lib/domain/transactions/transaction.types';
import type { Locale } from '@/lib/i18n/config';
import { getTodayInputValue } from '@/lib/i18n/date';
import type { Messages } from '@/lib/i18n/request';
import { DashboardContextLink } from '@/components/navigation/DashboardContextLink';
import { getDocumentDetailPath } from '@/lib/domain/documents/document-navigation';

type TransactionActionsMenuProps = {
  locale: Locale;
  farmId: string;
  labels: Messages['dashboard']['economy'];
  transaction: Transaction;
  contacts: Contact[];
  canDelete: boolean;
  compact?: boolean;
};

export function TransactionActionsMenu({
  locale,
  farmId,
  labels,
  transaction,
  contacts,
  canDelete,
  compact = false,
}: TransactionActionsMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isGeneratingInvoice, setIsGeneratingInvoice] = useState(false);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sourceHref = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`;
  const titleId = `transaction-actions-title-${transaction.id}`;

  async function handleGenerateInvoice(formData: FormData) {
    setIsGeneratingInvoice(true);
    try {
      const downloadUrl = await generateInvoicePdfAction(formData);
      window.location.assign(downloadUrl);
    } finally {
      setIsGeneratingInvoice(false);
    }
  }

  return (
    <>
      <button 
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`cursor-pointer list-none min-h-10 whitespace-nowrap rounded-full border border-border text-center font-semibold text-primary hover:bg-muted ${compact ? 'px-1.5 py-1 text-[10px] leading-none sm:min-h-0 sm:px-3 sm:py-1.5 sm:text-sm sm:leading-normal' : 'px-3 py-1.5 text-sm'}`}
      >
        {labels.manage}
      </button>

      {isOpen ? (
        <ModalDialog
          labelledBy={titleId}
          onClose={() => setIsOpen(false)}
          panelClassName="max-h-[calc(100vh-2rem)] max-w-xl overflow-y-auto"
        >
              <header className="flex items-start justify-between gap-4 border-b border-border p-5">
                <div>
                  <h3 id={titleId} className="text-xl font-bold text-foreground">
                    {labels.manage}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="gandeo-touch-target group flex h-11 w-11 items-center justify-center rounded-full bg-muted/50 text-muted-foreground transition-all hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <X className="h-4 w-4 transition-transform group-hover:rotate-90 group-hover:scale-110" />
                  <span className="sr-only">{labels.close}</span>
                </button>
              </header>
              <div className="p-5">
                <div className="grid gap-6">
                  {transaction.documentId ? (
                    <DashboardContextLink
                      href={getDocumentDetailPath(locale, transaction.documentId, farmId, sourceHref)}
                      returnTo={sourceHref}
                      className="w-fit rounded-full border border-border px-3 py-1.5 text-sm font-semibold text-primary hover:bg-muted"
                    >
                      {labels.viewDocument}
                    </DashboardContextLink>
                  ) : null}
                  <form action={updateTransactionAction} className="grid gap-4 md:grid-cols-2">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="farmId" value={farmId} />
                    <input type="hidden" name="transactionId" value={transaction.id} />
                    
                    <label className="block md:col-span-2">
                      <span className="mb-2 block text-sm font-medium text-foreground">{labels.description}</span>
                      <input required name="description" defaultValue={transaction.description} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                    </label>
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-foreground">{labels.baseAmount}</span>
                      <input type="number" step="0.01" name="baseAmount" defaultValue={transaction.baseAmount ?? ''} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="mb-2 block text-sm font-medium text-foreground">{labels.taxPercentage}</span>
                        <input type="number" step="0.01" name="taxPercentage" defaultValue={transaction.taxPercentage ?? ''} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                      </label>
                      <label className="block">
                        <span className="mb-2 block text-sm font-medium text-foreground">{labels.taxAmount}</span>
                        <input type="number" step="0.01" name="taxAmount" defaultValue={transaction.taxAmount ?? ''} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                      </label>
                    </div>
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-foreground">{labels.amount}</span>
                      <input required type="number" step="0.01" name="totalAmount" defaultValue={transaction.totalAmount} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                    </label>
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-foreground">{labels.currency}</span>
                      <input name="currency" defaultValue={transaction.currency} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                    </label>
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-foreground">{labels.type}</span>
                      <SearchableSelect name="type" defaultValue={transaction.type} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25">
                        <option value="expense">{labels.typeLabels.expense}</option>
                        <option value="income">{labels.typeLabels.income}</option>
                      </SearchableSelect>
                    </label>
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-foreground">{labels.status}</span>
                      <SearchableSelect name="status" defaultValue={transaction.status} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25">
                        <option value="confirmed">{labels.statusLabels.confirmed}</option>
                        <option value="cancelled">{labels.statusLabels.cancelled}</option>
                      </SearchableSelect>
                    </label>
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-foreground">{labels.contact}</span>
                      <SearchableSelect name="contactId" defaultValue={transaction.contactId ?? ''} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25">
                        <option value="">-</option>
                        {contacts.map((contact) => (
                          <option key={contact.id} value={contact.id}>{contact.name}</option>
                        ))}
                      </SearchableSelect>
                    </label>
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-foreground">{labels.category}</span>
                      <SearchableSelect name="category" defaultValue={transaction.category} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25">
                        {Object.entries(labels.categoryLabels).map(([value, label]) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </SearchableSelect>
                    </label>
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-foreground">{labels.date}</span>
                    <input type="date" name="date" defaultValue={transaction.date ?? getTodayInputValue()} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                    </label>
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-foreground">{labels.notes}</span>
                      <input name="notes" defaultValue={transaction.notes ?? ''} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                    </label>
                    <div className="flex flex-wrap gap-2 md:col-span-2 mt-2">
                      <button className="h-11 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground">
                        {labels.saveChanges}
                      </button>
                    </div>
                  </form>
                  <div className="flex flex-col gap-4 border-t border-border pt-6">
                    {canDelete ? <DeleteTransactionForm
                      locale={locale}
                      farmId={farmId}
                      transactionId={transaction.id}
                      label={labels.deleteTransaction}
                      cancelLabel={labels.monthlyReportCancel}
                      confirmText={labels.deleteConfirm}
                    /> : null}
                    {transaction.type === 'income' ? (
                      <form action={handleGenerateInvoice}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="farmId" value={farmId} />
                        <input type="hidden" name="transactionId" value={transaction.id} />
                        <button
                          disabled={isGeneratingInvoice}
                          aria-busy={isGeneratingInvoice}
                          className="h-11 w-full rounded-full border border-border bg-background px-6 text-sm font-semibold text-primary transition hover:bg-muted disabled:opacity-50 sm:w-auto"
                        >
                          {labels.generateInvoicePdf}
                        </button>
                      </form>
                    ) : null}
                  </div>
                </div>
              </div>
        </ModalDialog>
      ) : null}
    </>
  );
}
