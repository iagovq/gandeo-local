'use client';

import { useState } from 'react';
import { ExternalLink, X, FileDown, Loader2 } from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { PeriodPicker } from '@/components/dashboard/PeriodPicker';
import { generateMonthlyReportPdfAction } from '@/app/dashboard/actions';

export type MonthlyReportPreviewLabels = {
  previewEyebrow: string;
  title: string;
  cancel: string;
  close: string;
  monthLabel: string;
  yearLabel: string;
  periodSelector: string;
  done: string;
  saveAndDownload: string;
  openInNewTab: string;
  previewError: string;
  months: string[];
};

export function MonthlyReportPreviewModal({ 
  isOpen, 
  onClose, 
  farmId, 
  month, 
  year, 
  locale,
  labels,
}: { 
  isOpen: boolean; 
  onClose: () => void; 
  farmId: string; 
  month: number; 
  year: number; 
  locale: string;
  labels: MonthlyReportPreviewLabels;
}) {
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(month);
  const [selectedYear, setSelectedYear] = useState(year);

  const pdfUrl = `/api/reports/preview?farmId=${farmId}&month=${selectedMonth}&year=${selectedYear}&locale=${encodeURIComponent(locale)}`;

  if (!isOpen) return null;

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 5 }, (_, i) => currentYear - i);

  function handlePeriodChange(nextMonth: number, nextYear: number) {
    setIsLoading(true);
    setPreviewError(false);
    setSelectedMonth(nextMonth);
    setSelectedYear(nextYear);
  }

  async function handleGenerateReport(formData: FormData) {
    setIsGenerating(true);
    try {
      const downloadUrl = await generateMonthlyReportPdfAction(formData);
      window.location.assign(downloadUrl);
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <ModalDialog
      labelledBy="monthly-report-preview-title"
      onClose={onClose}
      fullScreen
      panelClassName="gandeo-surface relative flex min-w-0 flex-col overflow-hidden"
    >
      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex min-w-0 shrink-0 items-start justify-between gap-3 p-3 sm:p-5">
        <div className="pointer-events-auto min-w-0 max-w-[calc(100%-13rem)] rounded-[1.35rem] border border-border/70 bg-card/85 px-4 py-3 shadow-xl shadow-black/20 backdrop-blur-xl sm:max-w-none sm:px-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">{labels.previewEyebrow}</p>
          <h3 id="monthly-report-preview-title" className="mt-1 truncate text-lg font-bold text-foreground sm:text-2xl">{labels.title}</h3>
        </div>

        <div className="pointer-events-auto flex min-w-0 items-center gap-2 sm:gap-3">
          <PeriodPicker
            month={selectedMonth}
            year={selectedYear}
            monthOptions={labels.months}
            yearOptions={years}
            labels={{
              periodSelector: labels.periodSelector,
              monthSelector: labels.monthLabel,
              yearSelector: labels.yearLabel,
              done: labels.done,
            }}
            onChange={handlePeriodChange}
            onDraftChange={handlePeriodChange}
            className="bg-card/85 shadow-xl shadow-black/20 backdrop-blur-xl"
          />

          <button
            type="button"
            onClick={onClose}
            className="gandeo-touch-target group flex h-11 w-11 items-center justify-center rounded-full border border-border/70 bg-card/85 text-muted-foreground shadow-xl shadow-black/20 backdrop-blur-xl transition-all hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring"
            aria-label={labels.close}
            title={labels.close}
          >
            <X className="h-4 w-4 transition-transform group-hover:rotate-90 group-hover:scale-110" />
            <span className="sr-only">{labels.close}</span>
          </button>
        </div>
      </header>

      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-surface-raised">
        {isLoading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-card/65 backdrop-blur-sm">
            <Loader2 className="h-8 w-8 animate-spin text-primary" aria-label={labels.previewError} />
          </div>
        )}

        <iframe
          key={pdfUrl}
          src={`${pdfUrl}#view=FitH&zoom=page-width`}
          title={`${labels.title} ${labels.months[selectedMonth - 1]} ${selectedYear}`}
          className={`absolute inset-0 h-full w-full border-0 bg-white ${previewError ? 'hidden' : ''}`}
          onLoad={() => setIsLoading(false)}
          onError={() => {
            setIsLoading(false);
            setPreviewError(true);
          }}
        />
        {previewError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-card p-6 text-center">
            <p className="max-w-md text-sm font-semibold text-foreground">
              {labels.previewError}
            </p>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              {labels.openInNewTab}
            </a>
          </div>
        ) : null}
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-5">
        <div className="pointer-events-auto flex w-full max-w-xl items-center justify-center gap-2 rounded-[1.35rem] border border-border/70 bg-card/90 p-2 shadow-2xl shadow-black/25 backdrop-blur-xl sm:w-auto sm:gap-3 sm:p-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-11 min-w-0 flex-1 rounded-full border border-border bg-background/70 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted sm:flex-none sm:px-6 sm:text-sm"
          >
            {labels.cancel}
          </button>
          <a
            href={pdfUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/20 sm:hidden"
          >
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{labels.openInNewTab}</span>
          </a>
          <form action={handleGenerateReport} className="min-w-0 flex-1 sm:flex-none">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="farmId" value={farmId} />
            <input type="hidden" name="month" value={selectedMonth} />
            <input type="hidden" name="year" value={selectedYear} />
            <MonthlyReportSubmitButton
              isLoading={isLoading}
              isGenerating={isGenerating}
              label={labels.saveAndDownload}
            />
          </form>
        </div>
      </div>
    </ModalDialog>
  );
}

function MonthlyReportSubmitButton({
  isLoading,
  isGenerating,
  label,
}: {
  isLoading: boolean;
  isGenerating: boolean;
  label: string;
}) {
  return (
    <button
      type="submit"
      disabled={isLoading || isGenerating}
      aria-busy={isGenerating}
      className="flex h-11 min-w-0 items-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 sm:px-6 sm:text-sm"
    >
      {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
      {label}
    </button>
  );
}
