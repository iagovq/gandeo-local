'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { createManualTransactionAction } from '@/app/dashboard/actions';
import { EconomyActionIcon } from '@/components/dashboard/EconomyActionIcon';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { Locale } from '@/lib/i18n/config';
import { getTodayInputValue } from '@/lib/i18n/date';
import type { Messages } from '@/lib/i18n/request';

type CreateTransactionModalProps = {
  locale: Locale;
  farmId: string;
  labels: Messages['dashboard']['economy'];
};

export function CreateTransactionModal({ locale, farmId, labels }: CreateTransactionModalProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button 
        type="button" 
        onClick={() => setIsOpen(true)}
        className="group/action-card flex h-40 w-full min-w-0 flex-col items-center justify-center gap-4 rounded-[1.5rem] border border-primary/25 bg-primary p-5 text-center text-primary-foreground shadow-sm shadow-primary/15 transition duration-200 hover:-translate-y-1 hover:border-primary/50 hover:bg-primary/95 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary sm:p-6"
      >
        <EconomyActionIcon large inverse><Plus className="h-7 w-7" /></EconomyActionIcon>
        <span className="block max-w-full whitespace-normal break-words px-2 text-center text-base font-bold leading-5 sm:text-lg">
          {labels.manualTitle}
        </span>
      </button>

      {isOpen ? (
        <ModalDialog
          labelledBy="create-transaction-title"
          onClose={() => setIsOpen(false)}
          panelClassName="max-w-xl"
        >
            <header className="flex items-start justify-between gap-4 border-b border-border p-5">
              <div>
                <p className="text-xs font-semibold uppercase text-primary">{labels.title}</p>
                <h3 id="create-transaction-title" className="mt-1 text-2xl font-bold text-foreground">
                  {labels.manualTitle}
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
              <form action={createManualTransactionAction} className="grid gap-5 md:grid-cols-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="farmId" value={farmId} />
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.description}</span>
                  <input required name="description" className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.baseAmount}</span>
                  <input type="number" step="0.01" name="baseAmount" className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-foreground">{labels.taxPercentage}</span>
                    <input type="number" step="0.01" name="taxPercentage" className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-foreground">{labels.taxAmount}</span>
                    <input type="number" step="0.01" name="taxAmount" className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                  </label>
                </div>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.amount}</span>
                  <input required type="number" step="0.01" name="totalAmount" className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.currency}</span>
                  <input name="currency" defaultValue="EUR" className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.type}</span>
                  <SearchableSelect name="type" className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25">
                    <option value="expense">{labels.typeLabels.expense}</option>
                    <option value="income">{labels.typeLabels.income}</option>
                  </SearchableSelect>
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.category}</span>
                  <SearchableSelect name="category" className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25">
                    {Object.entries(labels.categoryLabels).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </SearchableSelect>
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.date}</span>
                  <input type="date" name="date" defaultValue={getTodayInputValue()} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                </label>
                <label className="block md:col-span-2">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.notes}</span>
                  <input name="notes" className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                </label>
                <div className="flex flex-wrap gap-2 md:col-span-2">
                  <button className="h-11 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground">
                    {labels.save}
                  </button>
                  <button type="button" onClick={() => setIsOpen(false)} className="h-11 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground hover:bg-muted">
                    {labels.monthlyReportCancel}
                  </button>
                </div>
              </form>
            </div>
        </ModalDialog>
      ) : null}
    </>
  );
}
