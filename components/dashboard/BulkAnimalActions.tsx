'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Download, Layers3, MoveRight, X } from 'lucide-react';
import {
  bulkAssignLotAction,
  bulkCreateTreatmentAction,
  bulkCreateWeightAction,
  bulkRetireAnimalsAction,
} from '@/app/dashboard/actions';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { OfflineActionForm } from '@/components/offline/OfflineActionForm';
import { exportAnimalsCsv } from '@/lib/domain/animals/animal-export';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type { Lot } from '@/lib/domain/lots/lot.types';
import type { Locale } from '@/lib/i18n/config';
import { getTodayInputValue } from '@/lib/i18n/date';
import type { Messages } from '@/lib/i18n/request';

type BulkMode = 'treatment' | 'weight' | 'lot' | 'retire' | null;
type LotOperation = 'add' | 'move';

const subscribeToPortalHost = () => () => {};

type BulkAnimalActionsProps = {
  locale: Locale;
  farmId: string;
  animals: Animal[];
  lots: Lot[];
  selectedAnimalIds: string[];
  lotNamesByAnimalId: Map<string, string>;
  labels: Messages['dashboard']['animals'];
  mode: BulkMode;
  lotOperation: LotOperation;
  selectedLotId: string;
  onModeChange: (mode: BulkMode) => void;
  onLotOperationChange: (operation: LotOperation) => void;
  onLotChange: (lotId: string) => void;
  onClear: () => void;
};

const fieldClass = 'h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';
const textareaClass = 'w-full rounded-2xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';

function BulkHidden({ locale, farmId, animalIds }: { locale: Locale; farmId: string; animalIds: string }) {
  return (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="farmId" value={farmId} />
      <input type="hidden" name="animalIds" value={animalIds} />
    </>
  );
}

function BulkField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-foreground">{label}</span>
      {children}
    </label>
  );
}

function downloadSelectedAnimals(animals: Animal[], lotNamesByAnimalId: Map<string, string>) {
  const csv = exportAnimalsCsv(animals, lotNamesByAnimalId);
  const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `animales-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function BulkAnimalActions({
  locale,
  farmId,
  animals,
  lots,
  selectedAnimalIds,
  lotNamesByAnimalId,
  labels,
  mode,
  lotOperation,
  selectedLotId,
  onModeChange,
  onLotOperationChange,
  onLotChange,
  onClear,
}: BulkAnimalActionsProps) {
  const selectedAnimals = useMemo(
    () => animals.filter((animal) => selectedAnimalIds.includes(animal.id)),
    [animals, selectedAnimalIds],
  );
  const selectedAnimalIdsValue = selectedAnimalIds.join(',');
  const portalHost = useSyncExternalStore(
    subscribeToPortalHost,
    () => document.body,
    () => null,
  );

  if (!portalHost) return null;

  return createPortal(
    <div
      data-dashboard-selection-actions
      role="region"
      aria-label={`${selectedAnimalIds.length} ${labels.bulk.selected}`}
      className="fixed inset-x-3 bottom-[var(--dashboard-dock-clearance)] z-[55] mx-auto max-h-[calc(100dvh-var(--dashboard-dock-clearance)-1rem)] max-w-5xl overflow-y-auto rounded-3xl border border-border bg-card p-4 shadow-2xl"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-bold text-foreground">{selectedAnimalIds.length} {labels.bulk.selected}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button type="button" onClick={() => onModeChange('treatment')} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">{labels.bulk.treatment}</button>
          <button type="button" onClick={() => onModeChange('weight')} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">{labels.bulk.weight}</button>
          {lots.length > 0 ? (
            <>
              <button type="button" onClick={() => { onLotOperationChange('add'); onModeChange('lot'); }} className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
                <Layers3 size={16} aria-hidden="true" />
                {labels.bulk.addToLot}
              </button>
              <button type="button" onClick={() => { onLotOperationChange('move'); onModeChange('lot'); }} className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
                <MoveRight size={16} aria-hidden="true" />
                {labels.bulk.moveToLot}
              </button>
            </>
          ) : null}
          <button type="button" onClick={() => onModeChange('retire')} className="rounded-full bg-danger px-4 py-2 text-sm font-semibold text-danger-foreground">{labels.bulk.exit}</button>
          <button type="button" onClick={() => downloadSelectedAnimals(selectedAnimals, lotNamesByAnimalId)} className="inline-flex items-center justify-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-primary">
            <Download size={16} aria-hidden="true" />
            {labels.bulk.export}
          </button>
          <button type="button" onClick={onClear} className="inline-flex items-center justify-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-primary">
            <X size={16} aria-hidden="true" />
            {labels.bulk.clearSelected}
          </button>
        </div>
      </div>

      {mode ? (
        <div className="mt-4 rounded-2xl border border-border bg-muted/40 p-4">
          {mode === 'treatment' ? (
            <OfflineActionForm
              action={bulkCreateTreatmentAction}
              operation="field.treatment.bulk"
              farmId={farmId}
              onQueued={onClear}
              className="grid gap-3 md:grid-cols-2"
            >
              <BulkHidden locale={locale} farmId={farmId} animalIds={selectedAnimalIdsValue} />
              <input type="hidden" name="type" value="treatment" />
              <BulkField label={labels.bulk.description}><input required name="description" className={fieldClass} /></BulkField>
              <BulkField label={labels.bulk.date}><input required type="date" name="treatmentDate" defaultValue={getTodayInputValue()} className={fieldClass} /></BulkField>
              <BulkField label={labels.bulk.dosage}><input name="dosage" className={fieldClass} /></BulkField>
              <BulkField label={labels.notes}><textarea name="notes" rows={2} className={textareaClass} /></BulkField>
              <button className="h-11 w-fit rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground md:self-end">{labels.bulk.saveTreatment}</button>
            </OfflineActionForm>
          ) : null}

          {mode === 'weight' ? (
            <OfflineActionForm
              action={bulkCreateWeightAction}
              operation="field.weight.bulk"
              farmId={farmId}
              onQueued={onClear}
              className="grid gap-3 md:grid-cols-2"
            >
              <BulkHidden locale={locale} farmId={farmId} animalIds={selectedAnimalIdsValue} />
              <BulkField label={labels.bulk.weightKg}><input required min="0" step="0.01" type="number" name="weightKg" className={fieldClass} /></BulkField>
              <BulkField label={labels.bulk.date}><input required type="date" name="weightDate" defaultValue={getTodayInputValue()} className={fieldClass} /></BulkField>
              <input type="hidden" name="source" value="manual" />
              <BulkField label={labels.notes}><textarea name="notes" rows={2} className={textareaClass} /></BulkField>
              <button className="h-11 w-fit rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground md:self-end">{labels.bulk.saveWeight}</button>
            </OfflineActionForm>
          ) : null}

          {mode === 'lot' ? (
            <OfflineActionForm
              action={bulkAssignLotAction}
              operation="field.lot.assign"
              farmId={farmId}
              onQueued={onClear}
              className="grid gap-3 md:grid-cols-2"
            >
              <BulkHidden locale={locale} farmId={farmId} animalIds={selectedAnimalIdsValue} />
              <input type="hidden" name="operation" value={lotOperation} />
              <BulkField label={labels.bulk.operation}>
                <SearchableSelect
                  name="lotId"
                  value={selectedLotId}
                  onValueChange={onLotChange}
                  className={fieldClass}
                  required
                >
                  <option value="">{labels.bulk.chooseLot}</option>
                  {lots.map((lot) => <option key={lot.id} value={lot.id}>{lot.name}</option>)}
                </SearchableSelect>
              </BulkField>
              {lotOperation === 'move' ? (
                <BulkField label={labels.bulk.date}>
                  <input required type="date" name="joinedAt" defaultValue={getTodayInputValue()} className={fieldClass} />
                </BulkField>
              ) : null}
              <button disabled={!selectedLotId} className="h-11 w-fit rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed md:self-end">
                {lotOperation === 'move' ? labels.bulk.saveMoveLot : labels.bulk.saveAddLot}
              </button>
            </OfflineActionForm>
          ) : null}

          {mode === 'retire' ? (
            <form
              action={bulkRetireAnimalsAction}
              className="grid gap-3 md:grid-cols-2"
              onSubmit={(event) => {
                if (!window.confirm(labels.bulk.confirmExit)) {
                  const form = event.currentTarget;
                  form.removeAttribute('data-action-pending');
                  form.removeAttribute('aria-busy');
                  form.querySelectorAll<HTMLElement>('[data-action-pending="true"]').forEach((element) => {
                    element.removeAttribute('data-action-pending');
                    element.removeAttribute('aria-busy');
                    element.removeAttribute('aria-disabled');
                    if (element instanceof HTMLButtonElement) element.disabled = false;
                  });
                  event.preventDefault();
                }
              }}
            >
              <BulkHidden locale={locale} farmId={farmId} animalIds={selectedAnimalIdsValue} />
              <div className="md:col-span-2">
                <p className="text-sm font-semibold text-danger">{labels.bulk.exitTitle}</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{labels.bulk.exitHelp}</p>
              </div>
              <BulkField label={labels.bulk.exitReason}>
                <SearchableSelect name="reason" className={fieldClass} required>
                  <option value="">{labels.bulk.exitReason}</option>
                  <option value="sold">{labels.retire.reasons.sold}</option>
                  <option value="slaughtered">{labels.retire.reasons.slaughtered}</option>
                  <option value="dead">{labels.retire.reasons.dead}</option>
                  <option value="exported">{labels.retire.reasons.exported}</option>
                  <option value="other">{labels.retire.reasons.other}</option>
                </SearchableSelect>
              </BulkField>
              <BulkField label={labels.bulk.exitDate}><input required type="date" name="date" defaultValue={getTodayInputValue()} className={fieldClass} /></BulkField>
              <BulkField label={labels.bulk.exitDestination}><input name="destination" className={fieldClass} /></BulkField>
              <BulkField label={labels.bulk.exitNotes}><textarea name="notes" rows={2} className={textareaClass} /></BulkField>
              <button className="h-11 w-fit rounded-full bg-danger px-5 text-sm font-semibold text-danger-foreground md:self-end">{labels.bulk.confirmExit}</button>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>,
    portalHost,
  );
}
