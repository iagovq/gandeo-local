'use client';

import { useId, useState } from 'react';
import type { ReactNode } from 'react';

import {
  createMedicationAction,
  createTreatmentAction,
  updateMedicationAction,
  updateTreatmentAction,
} from '@/app/dashboard/actions';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { DashboardPagination } from '@/components/dashboard/DashboardPagination';
import { useFarmAccess } from '@/components/dashboard/FarmAccessContext';
import { OfflineActionForm } from '@/components/offline/OfflineActionForm';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type {
  HealthSummary,
  Medication,
  MedicationTemplate,
  TreatmentType,
  TreatmentWithMedication,
} from '@/lib/domain/health/health.types';
import type { Locale } from '@/lib/i18n/config';
import { formatShortDate, getTodayInputValue } from '@/lib/i18n/date';
import type { Messages } from '@/lib/i18n/request';

type HealthLabels = Messages['dashboard']['healthModule'];

const treatmentTypes: TreatmentType[] = ['vaccination', 'treatment', 'deworming', 'surgery', 'other'];
const pageSize = 5;

function formatDate(dateStr: string, locale: Locale) {
  return formatShortDate(dateStr, locale, { year: true });
}

export function HealthPanel({
  locale,
  farmId,
  animals,
  treatments,
  medications,
  medicationTemplates,
  summary,
  labels,
  message,
  error,
}: {
  locale: Locale;
  farmId: string;
  animals: Animal[];
  treatments: TreatmentWithMedication[];
  medications: Medication[];
  medicationTemplates?: MedicationTemplate[];
  summary: HealthSummary;
  labels: HealthLabels;
  message?: string;
  error?: string;
}) {
  const { canEditFarmData } = useFarmAccess();
  const [activeTab, setActiveTab] = useState<'treatments' | 'medications'>('treatments');
  const [modal, setModal] = useState<'treatment' | 'medication' | null>(null);
  const [editingTreatment, setEditingTreatment] = useState<TreatmentWithMedication | null>(null);
  const [editingMedication, setEditingMedication] = useState<Medication | null>(null);
  const [createMedicationInline, setCreateMedicationInline] = useState(false);
  const [selectedMedicationValue, setSelectedMedicationValue] = useState('');
  const [treatmentPage, setTreatmentPage] = useState(1);
  const [medicationPage, setMedicationPage] = useState(1);

  const successMessage = message ? labels.messages[message as keyof typeof labels.messages] : null;
  const errorMessage = error ? labels.errors[error as keyof typeof labels.errors] ?? labels.errors.generic : null;
  const treatmentTotalPages = Math.max(1, Math.ceil(treatments.length / pageSize));
  const medicationTotalPages = Math.max(1, Math.ceil(medications.length / pageSize));
  const safeTreatmentPage = Math.min(treatmentPage, treatmentTotalPages);
  const safeMedicationPage = Math.min(medicationPage, medicationTotalPages);
  const visibleTreatments = treatments.slice((safeTreatmentPage - 1) * pageSize, safeTreatmentPage * pageSize);
  const visibleMedications = medications.slice((safeMedicationPage - 1) * pageSize, safeMedicationPage * pageSize);
  const localMedicationOptions = medications.map((medication) => ({
    id: medication.id,
    value: medication.id,
    label: medication.name,
    description: medication.activeIngredient ?? labels.noActiveIngredient,
  }));
  const templateOptions = (medicationTemplates ?? []).map((template) => ({
    id: template.id,
    value: `template:${template.id}`,
    label: template.name,
    description: [
      template.activeIngredient,
      template.cimaRegistration ? `CIMA ${template.cimaRegistration}` : null,
    ].filter(Boolean).join(' · ') || labels.templateSource,
  }));

  function closeModal() {
    setCreateMedicationInline(false);
    setSelectedMedicationValue('');
    setEditingTreatment(null);
    setEditingMedication(null);
    setModal(null);
  }

  return (
    <div data-liquid-surface className="gandeo-surface liquid-surface gandeo-copy-safe flex h-full min-h-[25rem] flex-col rounded-2xl p-4 md:p-5">
      <div className="flex flex-col gap-3 border-b border-border pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-foreground">{labels.title}</h3>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">{labels.subtitle}</p>
          </div>
          {canEditFarmData ? <div className="grid min-w-0 gap-2 sm:grid-cols-2 lg:w-60 lg:shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingTreatment(null);
                setCreateMedicationInline(false);
                setSelectedMedicationValue('');
                setModal('treatment');
              }}
              className="gandeo-touch-target min-h-11 min-w-0 w-full rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:opacity-90"
            >
              + {labels.addTreatment}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingMedication(null);
                setModal('medication');
              }}
              className="gandeo-touch-target min-h-11 min-w-0 w-full rounded-full border border-border bg-background px-3 text-xs font-semibold text-primary transition hover:bg-muted"
            >
              + {labels.addMedication}
            </button>
          </div> : null}
        </div>

        <div className="gandeo-control-surface grid min-w-0 grid-cols-3 gap-2 p-1">
          <Kpi value={summary.totalTreatments} label={labels.kpis.treatments} />
          <Kpi value={summary.pendingTreatments} label={labels.kpis.pending} />
          <Kpi value={summary.totalMedications} label={labels.kpis.medications} />
        </div>
      </div>

      {successMessage ? <Notice tone="success">{successMessage}</Notice> : null}
      {errorMessage ? <Notice tone="error">{errorMessage}</Notice> : null}

      <div className="gandeo-control-surface mt-4 flex gap-2 rounded-2xl border border-border bg-background p-1">
        <button
          type="button"
          onClick={() => setActiveTab('treatments')}
            className={`gandeo-touch-target min-h-11 flex-1 rounded-xl px-4 text-xs font-semibold transition-colors ${activeTab === 'treatments' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}
        >
          {labels.tabs.treatments}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('medications')}
            className={`gandeo-touch-target min-h-11 flex-1 rounded-xl px-4 text-xs font-semibold transition-colors ${activeTab === 'medications' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}
        >
          {labels.tabs.medications}
        </button>
      </div>

      <div className="mt-4 flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        {activeTab === 'treatments' ? (
          treatments.length === 0 ? (
            <p className="text-sm text-muted-foreground">{labels.emptyTreatments}</p>
          ) : (
            <>
              <div key={`health-treatments-page-${safeTreatmentPage}`} className="gandeo-pagination-page flex min-h-0 flex-col gap-2">
                {visibleTreatments.map((treatment) => (
                  <button
                    key={treatment.id}
                    type="button"
                    onClick={() => { if (!canEditFarmData) return;
                      setEditingTreatment(treatment);
                      setCreateMedicationInline(false);
                      setSelectedMedicationValue(treatment.medicationId ?? '');
                      setModal('treatment');
                    }}
                    className="flex w-full flex-col gap-3 rounded-xl border border-border bg-background p-3 text-left transition hover:border-primary/40 hover:bg-muted/40 sm:flex-row sm:items-start"
                  >
                    <span className="mt-0.5 shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                      {labels.typeLabels[treatment.type]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">{treatment.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {treatment.medication ? treatment.medication.name : labels.noMedication} · {formatDate(treatment.treatmentDate, locale)}
                      </p>
                    </div>
                    {treatment.withdrawalEndDate ? (
                      <span className="w-fit shrink-0 rounded-full bg-warning-muted px-2 py-0.5 text-[10px] font-bold text-warning">
                        {labels.withdrawal}: {formatDate(treatment.withdrawalEndDate, locale)}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
              <DashboardPagination page={safeTreatmentPage} totalPages={treatmentTotalPages} onPageChange={setTreatmentPage} labels={labels.pagination} className="mt-auto" />
            </>
          )
        ) : medications.length === 0 ? (
          <p className="text-sm text-muted-foreground">{labels.emptyMedications}</p>
          ) : (
            <>
              <div key={`health-medications-page-${safeMedicationPage}`} className="gandeo-pagination-page flex min-h-0 flex-col gap-2">
                {visibleMedications.map((medication) => (
                  <button
                    key={medication.id}
                    type="button"
                    onClick={() => { if (!canEditFarmData) return;
                      setEditingMedication(medication);
                      setModal('medication');
                    }}
                    className="flex w-full flex-col gap-3 rounded-xl border border-border bg-background p-3 text-left transition hover:border-primary/40 hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">{medication.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {medication.activeIngredient ?? labels.noActiveIngredient} · {medication.unit}
                      </p>
                    </div>
                    {medication.withdrawalDaysMeat ? (
                      <span className="rounded-full bg-warning-muted px-2 py-0.5 text-[10px] font-bold text-warning">
                        {medication.withdrawalDaysMeat} {labels.daysWithdrawal}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
              <DashboardPagination page={safeMedicationPage} totalPages={medicationTotalPages} onPageChange={setMedicationPage} labels={labels.pagination} className="mt-auto" />
            </>
        )}
      </div>

      {canEditFarmData && modal === 'treatment' ? (
        <Modal title={labels.newTreatment} closeLabel={labels.close} onClose={closeModal}>
          <OfflineActionForm
            action={editingTreatment ? updateTreatmentAction : createTreatmentAction}
            operation={editingTreatment ? 'field.treatment.update' : 'field.treatment.create'}
            farmId={farmId}
            onQueued={closeModal}
            className="grid gap-4 md:grid-cols-2"
          >
            <Hidden locale={locale} farmId={farmId} />
            {editingTreatment ? <input type="hidden" name="treatmentId" value={editingTreatment.id} /> : null}
            <Field label={labels.fields.animal}>
              <AnimalSelect animals={animals} labels={labels} defaultValue={editingTreatment?.animalId} />
            </Field>
            <Field label={labels.fields.type}>
              <SearchableSelect name="type" defaultValue={editingTreatment?.type ?? 'treatment'} className={inputClass}>
                {treatmentTypes.map((type) => <option key={type} value={type}>{labels.typeLabels[type]}</option>)}
              </SearchableSelect>
            </Field>
            <Field label={labels.fields.description}><input required name="description" defaultValue={editingTreatment?.description} className={inputClass} /></Field>
            <Field label={labels.fields.medication} wide>
              <SearchableSelect
                disabled={createMedicationInline}
                value={selectedMedicationValue}
                onValueChange={setSelectedMedicationValue}
                className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <option value="">{labels.noMedication}</option>
                {localMedicationOptions.length > 0 ? (
                  <optgroup label={labels.localCatalog}>
                    {localMedicationOptions.map((medication) => (
                      <option key={medication.id} value={medication.value}>
                        {medication.label}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {templateOptions.length > 0 ? (
                  <optgroup label={labels.templateCatalog}>
                    {templateOptions.map((template) => (
                      <option key={template.id} value={template.value}>
                        {template.label}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </SearchableSelect>
              <input
                type="hidden"
                name="medicationId"
                value={selectedMedicationValue.startsWith('template:') ? '' : selectedMedicationValue}
              />
              <input
                type="hidden"
                name="medicationTemplateId"
                value={selectedMedicationValue.startsWith('template:') ? selectedMedicationValue.slice('template:'.length) : ''}
              />
              {selectedMedicationValue.startsWith('template:') ? (
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  {labels.templateHelp}
                </p>
              ) : null}
            </Field>
            <Field label={labels.fields.dosage}><input name="dosage" defaultValue={editingTreatment?.dosage ?? ''} className={inputClass} /></Field>
            <Field label={labels.fields.date}><input required type="date" name="treatmentDate" defaultValue={editingTreatment?.treatmentDate ?? getTodayInputValue()} className={inputClass} /></Field>
            <Field label={labels.fields.status}>
              <SearchableSelect name="status" defaultValue={editingTreatment?.status ?? 'completed'} className={inputClass}>
                <option value="completed">{labels.statusLabels.completed}</option>
                <option value="scheduled">{labels.statusLabels.scheduled}</option>
                <option value="cancelled">{labels.statusLabels.cancelled}</option>
              </SearchableSelect>
            </Field>

            {!editingTreatment ? (
              <div className="rounded-2xl border border-border bg-background/70 p-3 md:col-span-2">
                <label className="flex items-start gap-3 text-sm font-semibold text-foreground">
                  <input
                    type="checkbox"
                    checked={createMedicationInline}
                    onChange={(event) => setCreateMedicationInline(event.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-border accent-[var(--primary)]"
                  />
                  <span>
                    {labels.addMedicationInline}
                    <span className="mt-1 block text-xs font-normal leading-5 text-muted-foreground">
                      {labels.addMedicationInlineHelp}
                    </span>
                  </span>
                </label>
                {createMedicationInline ? (
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <Field label={labels.fields.name}><input required name="newMedicationName" className={inputClass} /></Field>
                    <Field label={labels.fields.activeIngredient}><input name="newMedicationActiveIngredient" className={inputClass} /></Field>
                    <Field label={labels.fields.manufacturer}><input name="newMedicationManufacturer" className={inputClass} /></Field>
                    <Field label={labels.fields.unit}><input name="newMedicationUnit" defaultValue="ml" className={inputClass} /></Field>
                    <Field label={labels.fields.withdrawalMeat}><input name="newMedicationWithdrawalDaysMeat" type="number" min="0" step="0.5" className={inputClass} /></Field>
                    <Field label={labels.fields.withdrawalMilk}><input name="newMedicationWithdrawalDaysMilk" type="number" min="0" step="0.5" className={inputClass} /></Field>
                    <Field label={labels.fields.notes} wide><textarea name="newMedicationNotes" rows={2} className={textareaClass} /></Field>
                  </div>
                ) : null}
              </div>
            ) : null}

            <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} defaultValue={editingTreatment?.notes ?? ''} className={textareaClass} /></Field>
            <Submit label={labels.save} />
          </OfflineActionForm>
        </Modal>
      ) : null}

      {canEditFarmData && modal === 'medication' ? (
        <Modal title={labels.newMedication} closeLabel={labels.close} onClose={closeModal}>
          <OfflineActionForm
            action={editingMedication ? updateMedicationAction : createMedicationAction}
            operation={editingMedication ? 'field.medication.update' : 'field.medication.create'}
            farmId={farmId}
            onQueued={closeModal}
            className="grid gap-4 md:grid-cols-2"
          >
            <Hidden locale={locale} farmId={farmId} />
            {editingMedication ? <input type="hidden" name="medicationId" value={editingMedication.id} /> : null}
            <Field label={labels.fields.name}><input required name="name" defaultValue={editingMedication?.name} className={inputClass} /></Field>
            <Field label={labels.fields.activeIngredient}><input name="activeIngredient" defaultValue={editingMedication?.activeIngredient ?? ''} className={inputClass} /></Field>
            <Field label={labels.fields.manufacturer}><input name="manufacturer" defaultValue={editingMedication?.manufacturer ?? ''} className={inputClass} /></Field>
            <Field label={labels.fields.unit}><input name="unit" defaultValue={editingMedication?.unit ?? 'ml'} className={inputClass} /></Field>
            <Field label={labels.fields.withdrawalMeat}><input name="withdrawalDaysMeat" type="number" min="0" step="0.5" defaultValue={editingMedication?.withdrawalDaysMeat ?? ''} className={inputClass} /></Field>
            <Field label={labels.fields.withdrawalMilk}><input name="withdrawalDaysMilk" type="number" min="0" step="0.5" defaultValue={editingMedication?.withdrawalDaysMilk ?? ''} className={inputClass} /></Field>
            <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} defaultValue={editingMedication?.notes ?? ''} className={textareaClass} /></Field>
            <Submit label={labels.save} />
          </OfflineActionForm>
        </Modal>
      ) : null}
    </div>
  );
}

const inputClass = 'h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';
const textareaClass = 'w-full rounded-2xl border border-border bg-card px-3 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';

function Hidden({ locale, farmId }: { locale: Locale; farmId: string }) {
  return (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="farmId" value={farmId} />
    </>
  );
}

function AnimalSelect({
  animals,
  labels,
  name = 'animalId',
  defaultValue,
}: {
  animals: Animal[];
  labels: HealthLabels;
  name?: string;
  defaultValue?: string | null;
}) {
  return (
    <SearchableSelect required name={name} defaultValue={defaultValue} className={inputClass}>
      <option value="">{labels.fields.selectAnimal}</option>
      {animals.map((animal) => (
        <option key={animal.id} value={animal.id}>
          {animal.earTag}
          {animal.name ? ` · ${animal.name}` : ''}
        </option>
      ))}
    </SearchableSelect>
  );
}

function Modal({
  title,
  children,
  onClose,
  closeLabel,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  closeLabel: string;
}) {
  const headingId = useId();

  return (
    <ModalDialog labelledBy={headingId} onClose={onClose} panelClassName="max-w-2xl p-4 sm:p-5">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h3 id={headingId} className="text-xl font-bold text-foreground">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          className="grid h-9 w-9 place-items-center rounded-full border border-border bg-muted text-lg font-semibold text-muted-foreground hover:text-foreground"
          aria-label={closeLabel}
        >
          ×
        </button>
      </div>
      {children}
    </ModalDialog>
  );
}

function Kpi({ value, label }: { value: number; label: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-background px-1 py-3 text-center sm:px-4">
      <div className="text-xl font-extrabold text-foreground">{value}</div>
      <div className="mt-1 break-normal text-[9px] font-semibold uppercase leading-3 tracking-normal text-muted-foreground sm:text-[10px] sm:tracking-[0.08em]">{label}</div>
    </div>
  );
}

function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={wide ? 'block md:col-span-2' : 'block'}>
      <span className="mb-2 block text-sm font-medium text-foreground">{label}</span>
      {children}
    </label>
  );
}

function Submit({ label }: { label: string }) {
  return <button className="h-11 w-fit rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground md:col-span-2">{label}</button>;
}

function Notice({ children, tone }: { children: ReactNode; tone: 'success' | 'error' }) {
  return (
    <p className={`mt-4 rounded-2xl border px-4 py-3 text-sm font-medium ${tone === 'success' ? 'border-accent/30 bg-success-muted text-primary' : 'border-danger/30 bg-danger-muted text-danger'}`}>
      {children}
    </p>
  );
}
