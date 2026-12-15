'use client';

import { useMemo, useState } from 'react';
import { BookOpenText, Search, SlidersHorizontal } from 'lucide-react';

import { CuadernoActivityLauncher } from '@/components/dashboard/CuadernoActivityLauncher';
import { CuadernoEntryList } from '@/components/dashboard/CuadernoEntryList';
import type { PastureLabels } from '@/components/dashboard/PastureFormFields';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { CuadernoEntry, CuadernoEntryCategory } from '@/lib/domain/cuaderno/cuaderno-entries';
import type { FieldEvidenceDocumentCandidate } from '@/lib/domain/evidence/evidence.service';
import type { Lot } from '@/lib/domain/lots/lot.types';
import type { OperationalUnit, PastureSector } from '@/lib/domain/operations/operations.types';
import type { Pasture } from '@/lib/domain/pastures/pasture.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type CuadernoLabels = Messages['dashboard']['cuaderno'];
type FilterCategory = 'all' | CuadernoEntryCategory;

type CuadernoWorkspaceProps = {
  locale: Locale;
  farmId: string;
  entries: CuadernoEntry[];
  labels: CuadernoLabels;
  pastureLabels: PastureLabels;
  canRegisterActivity: boolean;
  operationalUnits: OperationalUnit[];
  sectors: PastureSector[];
  lots: Lot[];
  evidenceDocuments: FieldEvidenceDocumentCandidate[];
  pastures: Pasture[];
};

export function CuadernoWorkspace({
  locale,
  farmId,
  entries,
  labels,
  pastureLabels,
  canRegisterActivity,
  operationalUnits,
  sectors,
  lots,
  evidenceDocuments,
  pastures,
}: CuadernoWorkspaceProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<FilterCategory>('all');
  const normalizedSearch = search.trim().toLocaleLowerCase();

  const filteredEntries = useMemo(() => entries.filter((entry) => {
    if (category !== 'all' && entry.category !== category) return false;
    if (!normalizedSearch) return true;

    return [entry.title, entry.description, entry.pastureName ?? '']
      .join(' ')
      .toLocaleLowerCase()
      .includes(normalizedSearch);
  }), [category, entries, normalizedSearch]);

  const fieldCount = entries.filter((entry) => entry.category === 'field').length;
  const dairyCount = entries.filter((entry) => entry.category === 'dairy').length;
  const taskCount = entries.filter((entry) => entry.source === 'field_task').length;
  const evidenceCount = entries.filter((entry) => (entry.evidenceCount ?? 0) > 0 || (entry.evidenceAssets?.length ?? 0) > 0).length;
  const categoryOptions: Array<{ value: FilterCategory; label: string }> = [
    { value: 'all', label: labels.allCategories },
    ...Object.entries(labels.categoryLabels).map(([value, label]) => ({ value: value as CuadernoEntryCategory, label })),
  ];

  return (
    <section data-cuaderno-workspace className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 overflow-hidden rounded-[1.75rem] border border-border bg-card shadow-sm">
        <div className="border-b border-border p-5 md:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-primary">
                <BookOpenText className="h-4 w-4" aria-hidden="true" />
                <p className="text-xs font-bold uppercase tracking-[0.16em]">{labels.timelineTitle}</p>
              </div>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{labels.timelineText}</p>
            </div>
            {canRegisterActivity ? (
              <div id="registrar-actividad" className="shrink-0">
                <CuadernoActivityLauncher
                  locale={locale}
                  farmId={farmId}
                  labels={pastureLabels}
                  eyebrow={labels.eyebrow}
                  title={labels.activityAction}
                  text={labels.activityActionText}
                  buttonLabel={labels.activityAction}
                  operationalUnits={operationalUnits}
                  sectors={sectors}
                  lots={lots}
                  evidenceDocuments={evidenceDocuments}
                  pastures={pastures}
                />
              </div>
            ) : null}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
            <SummaryStat label={labels.summaryEntries} value={entries.length} />
            <SummaryStat label={labels.summaryField} value={fieldCount} />
            <SummaryStat label={labels.summaryDairy} value={dairyCount} />
            <SummaryStat label={labels.summaryTasks} value={taskCount} />
            <SummaryStat label={labels.summaryEvidence} value={evidenceCount} />
          </div>
        </div>

        <div className="border-b border-border bg-muted/10 p-5 md:p-6">
          <div className="flex items-center gap-2 text-sm font-bold text-foreground">
            <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{labels.filterTitle}</span>
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_14rem]">
            <label className="relative block">
              <span className="sr-only">{labels.searchLabel}</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={labels.searchPlaceholder}
                aria-label={labels.searchLabel}
                className="h-11 w-full rounded-xl border border-border bg-background pl-10 pr-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </label>
            <label>
              <span className="sr-only">{labels.filterTitle}</span>
              <SearchableSelect value={category} onValueChange={(value) => setCategory(value as FilterCategory)} name="cuadernoCategory" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20">
                {categoryOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </SearchableSelect>
            </label>
          </div>
          <p className="mt-3 text-xs font-semibold text-muted-foreground">{labels.results.replace('{count}', String(filteredEntries.length))}</p>
        </div>

        <div className="p-5 md:p-6">
          <CuadernoEntryList entries={filteredEntries} locale={locale} emptyMessage={labels.noResults} />
        </div>
      </div>

      <aside className="min-w-0">
        <details open className="overflow-hidden rounded-[1.75rem] border border-border bg-card shadow-sm">
          <summary className="flex cursor-pointer list-none items-center gap-3 border-b border-border p-5 outline-none transition hover:bg-muted/20 focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><BookOpenText className="h-4 w-4" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-foreground">{labels.previewPanelTitle}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{labels.previewPanelText}</span></span>
          </summary>
          <div className="space-y-3 p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">{labels.summaryTitle}</p>
            <p className="text-sm leading-6 text-muted-foreground">{labels.period}</p>
            <div className="space-y-2">
              {Object.entries(labels.categoryLabels).map(([value, label]) => {
                const count = entries.filter((entry) => entry.category === value).length;
                return <div key={value} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3 py-2"><span className="text-xs font-semibold text-muted-foreground">{label}</span><span className="text-xs font-bold text-foreground">{count}</span></div>;
              })}
            </div>
          </div>
        </details>
      </aside>
    </section>
  );
}

function SummaryStat({ label, value }: { label: string; value: number }) {
  return <div className="min-w-0 rounded-2xl border border-border bg-background px-3 py-3"><strong className="block text-xl font-extrabold text-foreground">{value}</strong><span className="mt-1 block truncate text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{label}</span></div>;
}
