import { RotateCcw, Trash2 } from 'lucide-react';

import { restoreDocumentAction } from '@/app/dashboard/actions';
import type { DocumentWithFiles } from '@/lib/domain/documents/document.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type TrashLabels = Messages['dashboard']['documentModule']['trash'];

type DocumentTrashPanelProps = {
  locale: Locale;
  farmId: string;
  documents: DocumentWithFiles[];
  labels: TrashLabels;
  canManageTrash: boolean;
  returnToTrash?: boolean;
};

function formatDate(value: string | null, locale: Locale) {
  if (!value) return '—';
  return new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

export function DocumentTrashPanel({
  locale,
  farmId,
  documents,
  labels,
  canManageTrash,
  returnToTrash = false,
}: DocumentTrashPanelProps) {
  if (documents.length === 0) return null;

  return (
    <section className="gandeo-surface gandeo-copy-safe rounded-[1.75rem] border border-border bg-muted/25 p-5 shadow-sm dark:shadow-none" aria-labelledby="document-trash-title">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning-muted text-warning">
          <Trash2 className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">{labels.eyebrow}</p>
          <h2 id="document-trash-title" className="mt-1 text-xl font-bold tracking-tight text-foreground">{labels.title}</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{labels.description}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-3">
        {documents.map((document) => (
          <article key={document.id} className="gandeo-surface flex flex-col gap-3 rounded-2xl border border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="truncate font-bold text-foreground">{document.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {document.sourceChannel} · {labels.deletedAt.replace('{date}', formatDate(document.deletedAt, locale))}
              </p>
              <p className="mt-1 text-xs font-semibold text-warning">
                {labels.purgeDate.replace('{date}', formatDate(document.purgeAfter, locale))}
              </p>
            </div>
            {canManageTrash ? (
              <form action={restoreDocumentAction} className="shrink-0">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="farmId" value={farmId} />
                <input type="hidden" name="documentId" value={document.id} />
                {returnToTrash ? <input type="hidden" name="returnTo" value="trash" /> : null}
                <button type="submit" data-action-feedback-label={labels.restoreButton} className="gandeo-touch-target inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-primary/25 px-4 text-sm font-bold text-primary transition hover:bg-primary/10">
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  {labels.restoreButton}
                </button>
              </form>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}
