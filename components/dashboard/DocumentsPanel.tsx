'use client';

import { DocumentUploadForm } from '@/components/dashboard/DocumentUploadForm';
import { DocumentsTable } from '@/components/dashboard/DocumentsTable';
import { useFarmAccess } from '@/components/dashboard/FarmAccessContext';
import { type DocumentWithFiles } from '@/lib/domain/documents/document.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type DocumentsPanelProps = {
  locale: Locale;
  farmId: string;
  documents: DocumentWithFiles[];
  messages: Messages['dashboard']['documentModule'];
  processingLabels: Messages['dashboard']['documentDetail'];
  uploadMessage?: string;
  uploadError?: string;
  previewMode?: boolean;
};

export function DocumentsPanel({
  locale,
  farmId,
  documents,
  messages,
  processingLabels,
  uploadMessage,
  uploadError,
  previewMode = false,
}: DocumentsPanelProps) {
  const { canEditFarmData } = useFarmAccess();

  return (
    <section id="documents" className="gandeo-copy-safe scroll-mt-24 mb-8 space-y-5">
      {uploadMessage === 'uploaded' ? (
        <p className="mb-5 rounded-md border border-accent/30 bg-success-muted px-3 py-2 text-sm text-primary">
          {messages.uploaded}
        </p>
      ) : null}

      {uploadMessage === 'confirmed' ? (
        <p className="mb-5 rounded-md border border-accent/30 bg-success-muted px-3 py-2 text-sm text-primary">
          {messages.confirmed}
        </p>
      ) : null}

      {uploadMessage === 'deleted' ? (
        <p className="mb-5 rounded-md border border-accent/30 bg-success-muted px-3 py-2 text-sm text-primary">
          {messages.deleted}
        </p>
      ) : null}

      {uploadMessage === 'restored' ? (
        <p className="mb-5 rounded-md border border-accent/30 bg-success-muted px-3 py-2 text-sm text-primary">
          {messages.restored}
        </p>
      ) : null}

      {uploadError ? (
        <p className="mb-5 rounded-md border border-danger/30 bg-danger-muted px-3 py-2 text-sm text-danger">
          {uploadError === 'fileTooLarge'
            ? messages.fileTooLarge
            : uploadError === 'fileTypeNotAllowed'
              ? messages.fileTypeNotAllowed
            : uploadError === 'fileRequired'
              ? messages.fileRequired
            : uploadError === 'titleTooLong'
              ? messages.titleTooLong
            : uploadError === 'rateLimited'
              ? messages.rateLimited
            : uploadError === 'deletePermissionDenied'
              ? messages.deletePermissionDenied
            : uploadError === 'deleteFileError'
              ? messages.deleteFileError
            : uploadError === 'deleteNotFound'
              ? messages.deleteNotFound
            : uploadError === 'restorePermissionDenied'
              ? messages.restorePermissionDenied
            : uploadError === 'restoreExpired'
              ? messages.restoreExpired
            : uploadError === 'restoreNotFound'
              ? messages.restoreNotFound
            : messages.uploadError}
        </p>
      ) : null}

      {canEditFarmData ? (
        <DocumentUploadForm
          locale={locale}
          farmId={farmId}
          messages={messages}
          processingLabels={processingLabels}
        />
      ) : null}

      <div className="gandeo-surface rounded-[1.75rem] border border-border bg-card shadow-sm dark:shadow-none">
        <DocumentsTable
          locale={locale}
          documents={documents}
          messages={messages}
          previewMode={previewMode}
        />
      </div>
    </section>
  );
}
