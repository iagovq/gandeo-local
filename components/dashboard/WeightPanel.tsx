'use client';

import { useId, useState, useTransition, type ReactNode } from 'react';

import { createWeightRecordAction, updateWeightRecordAction } from '@/app/dashboard/actions';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { DashboardPagination } from '@/components/dashboard/DashboardPagination';
import { useFarmAccess } from '@/components/dashboard/FarmAccessContext';
import { OfflineActionForm } from '@/components/offline/OfflineActionForm';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type { WeightRecordWithAnimal } from '@/lib/domain/weight/weight.types';
import type { Locale } from '@/lib/i18n/config';
import { formatShortDate, getTodayInputValue } from '@/lib/i18n/date';
import type { Messages } from '@/lib/i18n/request';

type WeightLabels = Messages['dashboard']['weightModule'];
const pageSize = 5;

function formatDate(dateStr: string, locale: Locale) {
  return formatShortDate(dateStr, locale);
}

export function WeightPanel({
  locale,
  farmId,
  animals,
  records,
  labels,
  message,
  error,
}: {
  locale: Locale;
  farmId: string;
  animals: Animal[];
  records: WeightRecordWithAnimal[];
  labels: WeightLabels;
  message?: string;
  error?: string;
}) {
  const { canEditFarmData } = useFarmAccess();
  const [modalRecord, setModalRecord] = useState<WeightRecordWithAnimal | 'new' | null>(null);
  const [isPending] = useTransition();
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(records.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRecords = records.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div data-liquid-surface className={`liquid-surface flex h-full min-h-[25rem] flex-col rounded-2xl p-4 md:p-5 ${isPending ? 'opacity-80' : ''}`}>
      <div className="flex flex-col gap-3 border-b border-border pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-foreground">{labels.title}</h3>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">{labels.subtitle}</p>
          </div>
          {canEditFarmData ? <button
            type="button"
            onClick={() => setModalRecord('new')}
            className="h-9 min-w-0 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:opacity-90 lg:shrink"
          >
            + {labels.addWeight}
          </button> : null}
        </div>

        <div className="rounded-xl border border-border bg-background px-4 py-3">
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{labels.trackedAnimals}</span>
          <span className="mt-1 block text-2xl font-extrabold text-foreground">{new Set(records.map((record) => record.animalId)).size}</span>
        </div>
      </div>

      {message ? (
        <p className="mt-4 rounded-xl border border-primary/20 bg-primary/10 px-3 py-2 text-sm text-primary">
          {labels.messages[message as keyof typeof labels.messages] ?? message}
        </p>
      ) : null}
      {error ? (
        <p className="mt-4 rounded-xl border border-danger/25 bg-danger-muted px-3 py-2 text-sm text-danger">
          {labels.errors[error as keyof typeof labels.errors] ?? labels.errors.weightCreateError}
        </p>
      ) : null}

      <div className="mt-4 flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        {records.length === 0 ? (
          <p className="text-sm text-muted-foreground">{labels.empty}</p>
        ) : (
          <>
            <div key={`weight-page-${safePage}`} className="gandeo-pagination-page flex min-h-0 flex-col gap-2">
              {visibleRecords.map((record) => (
                <button
                  key={record.id}
                  type="button"
                  onClick={() => { if (canEditFarmData) setModalRecord(record); }}
                  className="flex w-full items-center gap-3 rounded-xl border border-border bg-background p-3 text-left transition hover:-translate-y-0.5 hover:border-primary/40 hover:bg-muted/40 hover:shadow-sm"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                    {record.weightKg.toFixed(0)}
                    <span className="text-[10px]">kg</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {record.animal.earTag} {record.animal.name ? `(${record.animal.name})` : ''}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {labels.latest}: {formatDate(record.weightDate, locale)} · {labels.sourceLabels[record.source]}
                    </p>
                  </div>
                </button>
              ))}
            </div>
            <DashboardPagination page={safePage} totalPages={totalPages} onPageChange={setPage} labels={labels.pagination} className="mt-auto" />
          </>
        )}
      </div>

      {canEditFarmData && modalRecord ? (
        <Modal title={labels.newWeightTitle} closeLabel={labels.close} onClose={() => setModalRecord(null)}>
          <OfflineActionForm
            action={modalRecord === 'new' ? createWeightRecordAction : updateWeightRecordAction}
            operation={modalRecord === 'new' ? 'field.weight.create' : 'field.weight.update'}
            farmId={farmId}
            onQueued={() => setModalRecord(null)}
            className="grid gap-4"
          >
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="farmId" value={farmId} />
            {modalRecord !== 'new' ? <input type="hidden" name="recordId" value={modalRecord.id} /> : null}
            <label className="grid gap-1 text-sm font-medium text-foreground">
              {labels.fields.animal}
              <AnimalSelect animals={animals} labels={labels} defaultValue={modalRecord !== 'new' ? modalRecord.animalId : undefined} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-medium text-foreground">
                {labels.fields.weightKg}
                <input required min="0" step="0.01" type="number" name="weightKg" defaultValue={modalRecord !== 'new' ? modalRecord.weightKg : undefined} className={inputClass} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-foreground">
                {labels.fields.weightDate}
                <input required type="date" name="weightDate" defaultValue={modalRecord !== 'new' ? modalRecord.weightDate : getTodayInputValue()} className={inputClass} />
              </label>
            </div>
            <label className="grid gap-1 text-sm font-medium text-foreground">
              {labels.fields.source}
              <SearchableSelect name="source" defaultValue={modalRecord !== 'new' ? modalRecord.source : 'manual'} className={inputClass}>
                {Object.entries(labels.sourceLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </SearchableSelect>
            </label>
            <label className="grid gap-1 text-sm font-medium text-foreground">
              {labels.fields.notes}
              <textarea name="notes" rows={3} defaultValue={modalRecord !== 'new' ? modalRecord.notes ?? '' : ''} className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
            </label>
            <button disabled={isPending} className="h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-50">
              {labels.saveWeight}
            </button>
          </OfflineActionForm>
        </Modal>
      ) : null}
    </div>
  );
}

const inputClass = 'h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';

function AnimalSelect({ animals, labels, defaultValue }: { animals: Animal[]; labels: WeightLabels; defaultValue?: string }) {
  return (
    <SearchableSelect required name="animalId" defaultValue={defaultValue} className={inputClass}>
      <option value="">{labels.fields.chooseAnimal}</option>
      {animals.map((animal) => (
        <option key={animal.id} value={animal.id}>
          {animal.earTag}
          {animal.name ? ` - ${animal.name}` : ''}
        </option>
      ))}
    </SearchableSelect>
  );
}

function Modal({ title, children, onClose, closeLabel }: { title: string; children: ReactNode; onClose: () => void; closeLabel: string }) {
  const headingId = useId();

  return (
    <ModalDialog labelledBy={headingId} onClose={onClose} panelClassName="max-w-xl p-5">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h3 id={headingId} className="text-lg font-bold text-foreground">{title}</h3>
        <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-lg text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={closeLabel}>×</button>
      </div>
      {children}
    </ModalDialog>
  );
}
