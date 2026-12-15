'use client';

import { type ReactNode, useState } from 'react';
import { FileUp, X } from 'lucide-react';
import { importAnimalsCsvAction } from '@/app/dashboard/actions';
import { ModalDialog } from '@/components/ui/ModalPortal';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';
import { isSupportedAnimalFile, parseAnimalFile } from '@/lib/domain/animals/animal-file';

type ImportPreviewRow = {
  line: number;
  earTag: string;
  name: string;
  sex: string;
  status: string;
  valid: boolean;
  reason: string | null;
};

export function ImportAnimalsModal({
  locale,
  farmId,
  labels,
  trigger,
  variant = 'compact',
}: {
  locale: Locale;
  farmId: string;
  labels: Messages['dashboard']['animals'];
  trigger?: ReactNode;
  variant?: 'compact' | 'action';
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<ImportPreviewRow[]>([]);
  const [importError, setImportError] = useState<string | null>(null);

  const validImportRows = importPreview.filter((row) => row.valid);
  const triggerClassName = trigger
    ? 'group flex h-full min-h-[18rem] flex-col items-start justify-start rounded-2xl border border-border bg-background/80 p-5 text-left transition hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
    : variant === 'action'
      ? 'group/action-card flex min-h-32 w-full min-w-0 flex-col items-center justify-center gap-4 rounded-[1.5rem] border border-border bg-card p-5 text-center shadow-sm transition duration-200 hover:-translate-y-1 hover:border-primary/50 hover:bg-primary/5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary sm:min-h-36 sm:p-6'
      : 'group flex min-h-24 w-full flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card px-4 py-4 text-center shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring';

  async function handleImportFile(file: File | null) {
    setImportPreview([]);
    setImportError(null);

    if (!file) return;

    if (!isSupportedAnimalFile(file.name)) {
      setImportError(labels.import.xlsxUnsupported);
      return;
    }

    const bytes = await file.arrayBuffer();
    if (bytes.byteLength === 0) {
      setImportError(labels.import.emptyPreview);
      return;
    }
    const parsed = await parseAnimalFile(bytes, file.name);
    if (!parsed.recognized) {
      setImportError(labels.import.unrecognizedColumns);
      return;
    }
    if (parsed.rows.length === 0) {
      setImportError(labels.import.emptyPreview);
      return;
    }
    const errorLabels = { missingEarTag: labels.import.missingEarTag, duplicateEarTag: labels.import.duplicateEarTag, invalidSex: labels.import.invalidSex, invalidDate: labels.import.invalidDate };
    setImportPreview(parsed.rows.map((row) => ({ line: row.line, earTag: row.earTag, name: row.name, sex: row.sex, status: row.status, valid: row.valid, reason: row.errorCode ? errorLabels[row.errorCode] : null })));
  }

  return (
    <>
      <button
        type="button" 
        onClick={() => setIsOpen(true)}
        className={triggerClassName}
      >
        {trigger ?? <>
        <div className={variant === 'action'
          ? 'grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/10 transition duration-200 group-hover/action-card:scale-105 group-hover/action-card:bg-primary group-hover/action-card:text-primary-foreground'
          : 'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary'}>
          <FileUp className={variant === 'action' ? 'h-7 w-7' : 'h-6 w-6'} />
        </div>
        <span className={variant === 'action' ? 'block text-base font-bold leading-5 text-foreground sm:text-lg' : 'text-sm font-bold leading-5 text-foreground'}>
          {labels.import.title}
        </span>
        </>}
      </button>

      {isOpen ? (
        <ModalDialog
          labelledBy="import-animals-modal-title"
          onClose={() => setIsOpen(false)}
          panelClassName="max-w-4xl"
        >
            <header className="flex items-start justify-between gap-4 border-b border-border p-5">
              <div>
                <p className="text-xs font-semibold uppercase text-primary">{labels.title}</p>
                <h3 id="import-animals-modal-title" className="mt-1 text-2xl font-bold text-foreground">
                  {labels.import.title}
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
              <p className="mb-4 text-sm leading-6 text-muted-foreground">{labels.import.text}</p>
              <form action={importAnimalsCsvAction} className="grid gap-5">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="farmId" value={farmId} />
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.import.file}</span>
                  <input
                    name="file"
                    type="file"
                    accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    required
                    onChange={(event) => {
                      void handleImportFile(event.currentTarget.files?.[0] ?? null);
                    }}
                    className="block w-full rounded-2xl border border-border bg-card px-3 py-2 text-sm text-foreground file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-semibold file:text-primary-foreground"
                  />
                </label>
                {importError ? (
                  <p className="rounded-2xl border border-danger/25 bg-danger-muted px-4 py-3 text-sm text-danger">
                    {importError}
                  </p>
                ) : null}
                {importPreview.length > 0 ? (
                  <div className="overflow-x-auto rounded-2xl border border-border bg-card">
                    <table className="w-full min-w-[620px] text-left text-xs">
                      <thead className="gandeo-table-sticky-head gandeo-table-sticky-head--modal bg-muted text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">{labels.import.previewLine}</th>
                          <th className="px-3 py-2">{labels.earTag}</th>
                          <th className="px-3 py-2">{labels.name}</th>
                          <th className="px-3 py-2">{labels.sex}</th>
                          <th className="px-3 py-2">{labels.status}</th>
                          <th className="px-3 py-2">{labels.import.previewStatus}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {importPreview.map((row) => (
                          <tr key={row.line} className="gandeo-motion-table-row">
                            <td className="px-3 py-2 text-muted-foreground">{row.line}</td>
                            <td className="px-3 py-2 font-semibold text-foreground">{row.earTag || '-'}</td>
                            <td className="px-3 py-2 text-muted-foreground">{row.name || '-'}</td>
                            <td className="px-3 py-2 text-muted-foreground">{row.sex || '-'}</td>
                            <td className="px-3 py-2 text-muted-foreground">{row.status}</td>
                            <td className={row.valid ? 'px-3 py-2 text-primary' : 'px-3 py-2 text-danger'}>
                              {row.valid ? labels.import.validRow : row.reason}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2 mt-2">
                  <button
                    disabled={validImportRows.length === 0}
                    className="h-11 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-45 transition-colors hover:bg-primary/90"
                  >
                    {labels.import.button}
                  </button>
                  <button type="button" onClick={() => setIsOpen(false)} className="h-11 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground hover:bg-muted">
                    {labels.cancel}
                  </button>
                </div>
              </form>
            </div>
        </ModalDialog>
      ) : null}
    </>
  );
}
