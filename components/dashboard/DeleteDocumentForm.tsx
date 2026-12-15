"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

import { deleteDocumentAction } from "@/app/dashboard/actions";
import { ModalDialog } from "@/components/ui/ModalPortal";
import type { Locale } from "@/lib/i18n/config";

type DeleteDocumentFormProps = {
  locale: Locale;
  documentId: string;
  farmId: string;
  label: string;
  cancelLabel: string;
  confirmText: string;
  title?: string;
  compact?: boolean;
};

export function DeleteDocumentForm({
  locale,
  documentId,
  farmId,
  label,
  cancelLabel,
  confirmText,
  title,
  compact = false,
}: DeleteDocumentFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const titleId = `delete-document-title-${documentId}`;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={label}
        title={title ?? label}
        className={compact
          ? "inline-flex h-10 w-10 items-center justify-center rounded-full border border-danger/25 text-danger transition hover:bg-danger-muted focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-card"
          : "inline-flex items-center justify-center gap-2 rounded-full border border-danger/25 bg-danger-muted px-4 py-2 text-sm font-bold text-danger transition hover:border-danger/45 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-card"}
      >
        <TrashIcon />
        {compact ? null : <span>{label}</span>}
      </button>

      {isOpen ? (
        <ModalDialog labelledBy={titleId} onClose={() => setIsOpen(false)} panelClassName="max-w-md p-6">
          <h3 id={titleId} className="text-lg font-bold text-foreground">{label}</h3>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{confirmText}</p>
          <form action={deleteDocumentAction} className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="documentId" value={documentId} />
            <input type="hidden" name="farmId" value={farmId} />
            <button type="button" onClick={() => setIsOpen(false)} className="h-10 rounded-full border border-border px-4 text-sm font-semibold text-foreground">
              {cancelLabel}
            </button>
            <DeleteConfirmButton label={label} />
          </form>
        </ModalDialog>
      ) : null}
    </>
  );
}

function DeleteConfirmButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className="h-10 rounded-full bg-danger px-4 text-sm font-semibold text-danger-foreground disabled:opacity-60">
      {label}
    </button>
  );
}

function TrashIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
      <path d="M3 6h18" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}
