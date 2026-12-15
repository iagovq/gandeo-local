"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

import { deleteTransactionAction } from "@/app/dashboard/actions";
import { ModalDialog } from "@/components/ui/ModalPortal";
import type { Locale } from "@/lib/i18n/config";

type DeleteTransactionFormProps = {
  locale: Locale;
  farmId: string;
  transactionId: string;
  label: string;
  cancelLabel: string;
  confirmText: string;
};

export function DeleteTransactionForm({ locale, farmId, transactionId, label, cancelLabel, confirmText }: DeleteTransactionFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const titleId = `delete-transaction-title-${transactionId}`;

  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} className="h-10 rounded-full border border-danger/25 bg-danger-muted px-4 text-sm font-semibold text-danger transition hover:border-danger/45">
        {label}
      </button>
      {isOpen ? (
        <ModalDialog labelledBy={titleId} onClose={() => setIsOpen(false)} panelClassName="max-w-md p-6">
          <h3 id={titleId} className="text-lg font-bold text-foreground">{label}</h3>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{confirmText}</p>
          <form action={deleteTransactionAction} className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="farmId" value={farmId} />
            <input type="hidden" name="transactionId" value={transactionId} />
            <button type="button" onClick={() => setIsOpen(false)} className="h-10 rounded-full border border-border px-4 text-sm font-semibold text-foreground">{cancelLabel}</button>
            <DeleteTransactionConfirmButton label={label} />
          </form>
        </ModalDialog>
      ) : null}
    </>
  );
}

function DeleteTransactionConfirmButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} aria-busy={pending} className="h-10 rounded-full bg-danger px-4 text-sm font-semibold text-danger-foreground disabled:opacity-60">{label}</button>;
}
