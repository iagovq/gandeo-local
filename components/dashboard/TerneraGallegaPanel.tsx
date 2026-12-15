'use client';

import { ShieldCheck, AlertCircle } from 'lucide-react';
import type { IxpSummary } from '@/lib/domain/animals/ixp.service';
import type { Messages } from '@/lib/i18n/request';
import type { Locale } from '@/lib/i18n/config';

type TerneraGallegaPanelProps = {
  locale: Locale;
  farmId: string;
  summary: IxpSummary;
  labels: Messages['dashboard']['animals'];
};

function downloadCsv(content: string, filename: string) {
  const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function TerneraGallegaPanel({ summary, labels }: TerneraGallegaPanelProps) {
  function handleExport() {
    if (summary.pendingAnimals.length === 0) return;

    const headers = labels.terneraGallega.csvHeaders.join(';');
    const today = new Date();
    
    const rows = summary.pendingAnimals.map(animal => {
      let days = '-';
      if (animal.birthDate) {
        const diffTime = Math.abs(today.getTime() - new Date(animal.birthDate).getTime());
        days = Math.ceil(diffTime / (1000 * 60 * 60 * 24)).toString();
      }
      return [
        animal.earTag,
        animal.name || '',
        animal.sex === 'female' ? 'H' : animal.sex === 'male' ? 'M' : '',
        animal.birthDate || '',
        animal.breed || '',
        animal.motherEarTag || '',
        days
      ].join(';');
    });

    const csvContent = [headers, ...rows].join('\n');
    downloadCsv(csvContent, `ternera-gallega-pendientes-${new Date().toISOString().split('T')[0]}.csv`);
  }

  return (
    <section className="mb-6 rounded-[2rem] border border-border bg-card p-6 md:p-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-primary">
            <ShieldCheck className="h-4 w-4" />
            {labels.terneraGallega.badge}
          </div>
          <h2 className="mt-3 text-2xl font-bold text-foreground">{labels.terneraGallega.title}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {labels.terneraGallega.summary.replace('{count}', String(summary.inscribedCount))}
          </p>
        </div>

        <div className="flex shrink-0 gap-3">
          <button
            type="button"
            onClick={handleExport}
            disabled={summary.pendingCount === 0}
            className="inline-flex h-10 w-full sm:w-auto items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {labels.terneraGallega.export}
          </button>
        </div>
      </div>

      {summary.pendingCount > 0 ? (
        <div className={`mt-6 flex items-start gap-3 rounded-2xl border p-4 ${summary.urgentPendingCount > 0 ? 'border-danger/30 bg-danger-muted' : 'border-warning/30 bg-warning-muted'}`}>
          <AlertCircle className={`mt-0.5 h-5 w-5 shrink-0 ${summary.urgentPendingCount > 0 ? 'text-danger' : 'text-warning'}`} />
          <div>
            <h3 className={`text-sm font-bold ${summary.urgentPendingCount > 0 ? 'text-danger' : 'text-warning-foreground'}`}>
              {labels.terneraGallega.attention.replace('{count}', String(summary.pendingCount))}
            </h3>
            <p className={`mt-1 text-sm ${summary.urgentPendingCount > 0 ? 'text-danger/90' : 'text-warning-foreground/90'}`}>
              {summary.urgentPendingCount > 0 
                ? labels.terneraGallega.urgent.replace('{count}', String(summary.urgentPendingCount))
                : labels.terneraGallega.reminder}
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
