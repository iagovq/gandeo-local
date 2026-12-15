'use client';

import { Pencil, X } from 'lucide-react';
import type { ReactNode } from 'react';

import {
  createAnimalFeedRecordAction,
  createBirthAction,
  createBreedingEventAction,
  createGestationEventAction,
  createHeatDetectionAction,
  createManualTransactionAction,
  createTreatmentAction,
  updateBirthAction,
  updateBreedingEventAction,
  updateGestationEventAction,
  updateHeatDetectionAction,
  updateTransactionAction,
  updateTreatmentAction,
  updateWeightRecordAction,
} from '@/app/dashboard/actions';
import { OfflineActionForm } from '@/components/offline/OfflineActionForm';
import { BirthOffspringFields } from '@/components/dashboard/reproduction/BirthOffspringFields';
import { BirthSireFields } from '@/components/dashboard/reproduction/BirthSireFields';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type { TreatmentType, TreatmentWithMedication } from '@/lib/domain/health/health.types';
import type { BirthWithDetails, BreedingEventWithDetails, HeatDetection } from '@/lib/domain/reproduction/reproduction.types';
import type { GestationEvent } from '@/lib/domain/reproduction/gestation-event.types';
import type { Transaction } from '@/lib/domain/transactions/transaction.types';
import type { WeightRecord } from '@/lib/domain/weight/weight.types';
import { getTodayInputValue } from '@/lib/i18n/date';
import type { Locale } from '@/lib/i18n/config';
import type { AnimalMessages } from '@/lib/i18n/animal-messages';

type DashboardLabels = AnimalMessages;
type AnimalLabels = DashboardLabels['animals'];

export type AnimalDetailRecordEditorState =
  | { type: 'new-treatment' }
  | { type: 'treatment'; record: TreatmentWithMedication }
  | { type: 'new-heat' }
  | { type: 'heat'; record: HeatDetection }
  | { type: 'new-breeding' }
  | { type: 'breeding'; record: BreedingEventWithDetails }
  | { type: 'new-birth' }
  | { type: 'birth'; record: BirthWithDetails }
  | { type: 'new-gestation' }
  | { type: 'gestation'; record: GestationEvent }
  | { type: 'weight'; record: WeightRecord }
  | { type: 'new-feeding' }
  | { type: 'new-transaction' }
  | { type: 'transaction'; record: Transaction }
  | null;

type AnimalDetailRecordEditorProps = {
  locale: Locale;
  farmId: string;
  animalId: string;
  availableAnimals: Animal[];
  state: AnimalDetailRecordEditorState;
  labels: AnimalLabels;
  dashboard: DashboardLabels;
  onClose: () => void;
};

const inputClass = 'h-11 w-full min-w-0 rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';
const textareaClass = 'w-full min-w-0 rounded-2xl border border-border bg-background px-3 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';
const treatmentTypes: TreatmentType[] = ['vaccination', 'treatment', 'deworming', 'surgery', 'other'];

export function AnimalDetailRecordEditor({
  locale,
  farmId,
  animalId,
  availableAnimals,
  state,
  labels,
  dashboard,
  onClose,
}: AnimalDetailRecordEditorProps) {
  if (!state) return null;

  const isNew = state.type.startsWith('new-');
  const title = `${isNew ? labels.detail.new : labels.edit}: ${getRecordTitle(state.type, dashboard)}`;
  const headingId = `animal-record-editor-${state.type}`;

  return (
    <section aria-labelledby={headingId} className="min-w-0 overflow-hidden rounded-3xl border border-primary/25 bg-gradient-to-br from-primary/10 via-muted/20 to-card shadow-sm">
      <header className="relative flex min-w-0 items-start justify-between gap-4 border-b border-border p-4 sm:p-5">
        <div className="min-w-0 pr-12">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            {labels.edit}
          </p>
          <h3 id={headingId} className="mt-1 break-words text-xl font-bold text-foreground">{title}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="gandeo-touch-target group absolute right-4 top-4 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted/50 text-muted-foreground transition hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring sm:static"
          aria-label={dashboard.healthModule.close}
        >
          <X className="h-4 w-4 transition-transform group-hover:rotate-90" aria-hidden="true" />
        </button>
      </header>

      <div className="min-w-0 p-4 sm:p-5">
        {state.type === 'new-treatment' ? (
          <TreatmentCreator locale={locale} farmId={farmId} animalId={animalId} dashboard={dashboard} onClose={onClose} />
        ) : state.type === 'treatment' ? (
          <TreatmentEditor locale={locale} farmId={farmId} animalId={animalId} record={state.record} dashboard={dashboard} onClose={onClose} />
        ) : state.type === 'new-heat' ? (
          <HeatCreator locale={locale} farmId={farmId} animalId={animalId} dashboard={dashboard} onClose={onClose} />
        ) : state.type === 'heat' ? (
          <HeatEditor locale={locale} farmId={farmId} animalId={animalId} record={state.record} dashboard={dashboard} onClose={onClose} />
        ) : state.type === 'new-breeding' ? (
          <BreedingCreator locale={locale} farmId={farmId} animalId={animalId} dashboard={dashboard} onClose={onClose} />
        ) : state.type === 'breeding' ? (
          <BreedingEditor locale={locale} farmId={farmId} animalId={animalId} record={state.record} dashboard={dashboard} onClose={onClose} />
        ) : state.type === 'new-birth' ? (
          <BirthCreator locale={locale} farmId={farmId} animalId={animalId} availableAnimals={availableAnimals} dashboard={dashboard} onClose={onClose} />
        ) : state.type === 'birth' ? (
          <BirthEditor locale={locale} farmId={farmId} animalId={animalId} availableAnimals={availableAnimals} record={state.record} dashboard={dashboard} onClose={onClose} />
        ) : state.type === 'new-gestation' ? (
          <GestationCreator locale={locale} farmId={farmId} animalId={animalId} dashboard={dashboard} onClose={onClose} />
        ) : state.type === 'gestation' ? (
          <GestationEditor locale={locale} farmId={farmId} animalId={animalId} record={state.record} dashboard={dashboard} onClose={onClose} />
        ) : state.type === 'weight' ? (
          <WeightEditor locale={locale} farmId={farmId} animalId={animalId} record={state.record} dashboard={dashboard} onClose={onClose} />
        ) : state.type === 'new-feeding' ? (
          <FeedingCreator locale={locale} farmId={farmId} animalId={animalId} dashboard={dashboard} onClose={onClose} />
        ) : state.type === 'new-transaction' ? (
          <TransactionCreator locale={locale} farmId={farmId} animalId={animalId} dashboard={dashboard} onClose={onClose} />
        ) : (
          <TransactionEditor locale={locale} farmId={farmId} animalId={animalId} record={state.record} dashboard={dashboard} onClose={onClose} />
        )}
      </div>
    </section>
  );
}

function getRecordTitle(type: Exclude<AnimalDetailRecordEditorState, null>['type'], dashboard: DashboardLabels) {
  const titles = {
    'new-treatment': dashboard.healthModule.newTreatment,
    treatment: dashboard.healthModule.newTreatment,
    'new-heat': dashboard.breedingModule.newHeat,
    heat: dashboard.breedingModule.newHeat,
    'new-breeding': dashboard.breedingModule.newBreeding,
    breeding: dashboard.breedingModule.newBreeding,
    'new-birth': dashboard.breedingModule.newBirth,
    birth: dashboard.breedingModule.newBirth,
    'new-gestation': dashboard.breedingModule.newGestation,
    gestation: dashboard.breedingModule.newGestation,
    weight: dashboard.weightModule.newWeightTitle,
    'new-feeding': dashboard.animals.detail.tabs.feeding,
    'new-transaction': dashboard.economy.movement,
    transaction: dashboard.economy.movement,
  } as const;
  return titles[type];
}

function DetailFields({ locale, farmId, animalId, tab, recordId, children }: { locale: Locale; farmId: string; animalId: string; tab: string; recordId?: { name: string; value: string }; children: ReactNode }) {
  return (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="farmId" value={farmId} />
      <input type="hidden" name="returnTo" value="animal-detail" />
      <input type="hidden" name="detailAnimalId" value={animalId} />
      <input type="hidden" name="detailTab" value={tab} />
      {recordId ? <input type="hidden" name={recordId.name} value={recordId.value} /> : null}
      {children}
    </>
  );
}

function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={`grid min-w-0 gap-2 text-sm font-semibold text-foreground ${wide ? 'md:col-span-2' : ''}`}><span className="break-words">{label}</span>{children}</label>;
}

function Footer({ save, cancel, onClose }: { save: string; cancel: string; onClose: () => void }) {
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end md:col-span-2">
      <button type="button" onClick={onClose} className="h-11 w-full rounded-full border border-border px-5 text-sm font-bold text-foreground transition hover:bg-muted sm:w-auto">{cancel}</button>
      <button type="submit" className="h-11 w-full rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:opacity-90 sm:w-auto">{save}</button>
    </div>
  );
}

function TreatmentCreator({ locale, farmId, animalId, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.healthModule;
  return (
    <OfflineActionForm action={createTreatmentAction} operation="field.treatment.create" farmId={farmId} onQueued={onClose} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="health"><input type="hidden" name="animalId" value={animalId} /></DetailFields>
      <Field label={labels.fields.type}><SearchableSelect name="type" defaultValue="treatment" className={inputClass}>{treatmentTypes.map((type) => <option key={type} value={type}>{labels.typeLabels[type]}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.status}><SearchableSelect name="status" defaultValue="completed" className={inputClass}><option value="completed">{labels.statusLabels.completed}</option><option value="scheduled">{labels.statusLabels.scheduled}</option><option value="cancelled">{labels.statusLabels.cancelled}</option></SearchableSelect></Field>
      <Field label={labels.fields.description} wide><input required name="description" className={inputClass} /></Field>
      <Field label={labels.fields.medication} wide><input name="newMedicationName" className={inputClass} placeholder={labels.noMedication} /></Field>
      <Field label={labels.fields.dosage}><input name="dosage" className={inputClass} /></Field>
      <Field label={labels.fields.date}><input required type="date" name="treatmentDate" defaultValue={getTodayInputValue()} className={inputClass} /></Field>
      <Field label={labels.fields.administeredBy}><input name="administeredBy" className={inputClass} /></Field>
      <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} className={textareaClass} /></Field>
      <Footer save={labels.save} cancel={dashboard.animals.cancel} onClose={onClose} />
    </OfflineActionForm>
  );
}

function HeatCreator({ locale, farmId, animalId, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.breedingModule;
  return (
    <OfflineActionForm action={createHeatDetectionAction} operation="field.heat.create" farmId={farmId} onQueued={onClose} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="breeding"><input type="hidden" name="animalId" value={animalId} /></DetailFields>
      <Field label={labels.fields.date}><input required type="date" name="detectionDate" defaultValue={getTodayInputValue()} className={inputClass} /></Field>
      <Field label={labels.fields.intensity}><SearchableSelect name="intensity" defaultValue="moderate" className={inputClass}><option value="weak">{labels.intensityLabels.weak}</option><option value="moderate">{labels.intensityLabels.moderate}</option><option value="strong">{labels.intensityLabels.strong}</option></SearchableSelect></Field>
      <Field label={labels.fields.method}><SearchableSelect name="method" defaultValue="visual" className={inputClass}>{Object.entries(labels.heatMethodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} className={textareaClass} /></Field>
      <Footer save={labels.save} cancel={dashboard.animals.cancel} onClose={onClose} />
    </OfflineActionForm>
  );
}

function BreedingCreator({ locale, farmId, animalId, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.breedingModule;
  return (
    <OfflineActionForm action={createBreedingEventAction} operation="field.breeding.create" farmId={farmId} onQueued={onClose} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="breeding"><input type="hidden" name="femaleId" value={animalId} /></DetailFields>
      <Field label={labels.fields.method}><SearchableSelect name="method" defaultValue="ai" className={inputClass}>{Object.entries(labels.methodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.status}><SearchableSelect name="status" defaultValue="pending" className={inputClass}>{Object.entries(labels.statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.date}><input required type="date" name="eventDate" defaultValue={getTodayInputValue()} className={inputClass} /></Field>
      <Field label={labels.fields.expectedBirth}><input type="date" name="expectedBirthDate" className={inputClass} /></Field>
      <Field label={labels.fields.externalSire}><input name="sireName" className={inputClass} /></Field>
      <Field label={labels.fields.sireBreed}><SearchableSelect name="sireBreed" className={inputClass} allowCustomValue><option value="">—</option>{Object.entries(labels.sireBreedOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.semenBatch}><input name="semenBatch" className={inputClass} /></Field>
      <Field label={labels.fields.technician}><input name="technician" className={inputClass} /></Field>
      <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} className={textareaClass} /></Field>
      <Footer save={labels.save} cancel={dashboard.animals.cancel} onClose={onClose} />
    </OfflineActionForm>
  );
}

function BirthCreator({ locale, farmId, animalId, availableAnimals, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; availableAnimals: Animal[]; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.breedingModule;
  return (
    <OfflineActionForm action={createBirthAction} operation="field.birth.create" farmId={farmId} onQueued={onClose} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="breeding"><input type="hidden" name="motherId" value={animalId} /></DetailFields>
      <Field label={labels.fields.date}><input required type="date" name="birthDate" defaultValue={getTodayInputValue()} className={inputClass} /></Field>
      <Field label={labels.birthFields.birthTime}><input type="time" name="birthTime" className={inputClass} /></Field>
      <Field label={labels.birthFields.birthPlace}><input name="birthPlace" maxLength={160} className={inputClass} /></Field>
      <Field label={labels.birthFields.difficulty}><SearchableSelect required name="deliveryDifficulty" defaultValue="unknown" className={inputClass}>{Object.entries(labels.difficultyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.birthFields.intervention}><SearchableSelect name="deliveryIntervention" defaultValue="none" className={inputClass}>{Object.entries(labels.interventionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.birthFields.veterinarian}><SearchableSelect required name="veterinarianAttended" defaultValue="" className={inputClass}><option value="">—</option><option value="true">{labels.yesNo.yes}</option><option value="false">{labels.yesNo.no}</option></SearchableSelect></Field>
      <BirthSireFields animals={availableAnimals} labels={labels} />
      <Field label={labels.fields.assistedBy}><input name="assistedBy" className={inputClass} /></Field>
      <Field label={labels.fields.complications} wide><textarea name="complications" rows={2} className={textareaClass} /></Field>
      <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} className={textareaClass} /></Field>
      <BirthOffspringFields labels={labels} />
      <Footer save={labels.save} cancel={dashboard.animals.cancel} onClose={onClose} />
    </OfflineActionForm>
  );
}

function GestationCreator({ locale, farmId, animalId, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.breedingModule;
  return (
    <OfflineActionForm action={createGestationEventAction} operation="field.gestation.create" farmId={farmId} onQueued={onClose} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="breeding"><input type="hidden" name="animalId" value={animalId} /></DetailFields>
      <Field label={labels.fields.gestationType}><SearchableSelect name="eventType" defaultValue="other" className={inputClass}>{Object.entries(labels.gestationTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.date}><input required type="date" name="eventDate" defaultValue={getTodayInputValue()} className={inputClass} /></Field>
      <Field label={labels.fields.outcome}><SearchableSelect name="outcome" defaultValue="" className={inputClass}><option value="">{labels.gestationOutcomeLabels.unknown}</option>{Object.entries(labels.gestationOutcomeLabels).filter(([value]) => value !== 'unknown').map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.pregnancyWeeks}><input type="number" min="0" max="52" step="1" name="pregnancyWeeks" className={inputClass} /></Field>
      <Field label={labels.fields.treatment}><input name="treatment" className={inputClass} /></Field>
      <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} className={textareaClass} /></Field>
      <Footer save={labels.save} cancel={dashboard.animals.cancel} onClose={onClose} />
    </OfflineActionForm>
  );
}

function FeedingCreator({ locale, farmId, animalId, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.animals;
  const detailLabels = labels.detail;
  return (
    <form action={createAnimalFeedRecordAction} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="feeding"><input type="hidden" name="animalId" value={animalId} /></DetailFields>
      <Field label={detailLabels.feedProduct}><input name="optionCode" className={inputClass} placeholder={detailLabels.feedProductPlaceholder} /></Field>
      <Field label={detailLabels.feedQuantity}><input name="quantityKg" inputMode="decimal" className={inputClass} /></Field>
      <Field label={detailLabels.feedDate}><input type="date" name="recordDate" defaultValue={getTodayInputValue()} className={inputClass} /></Field>
      <Field label={labels.notes} wide><textarea name="notes" rows={3} className={textareaClass} /></Field>
      <Footer save={detailLabels.saveFeed} cancel={dashboard.animals.cancel} onClose={onClose} />
    </form>
  );
}

function TransactionCreator({ locale, farmId, animalId, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.economy;
  return (
    <form action={createManualTransactionAction} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="economy"><input type="hidden" name="animalId" value={animalId} /></DetailFields>
      <Field label={labels.description} wide><input required name="description" className={inputClass} /></Field>
      <Field label={labels.type}><SearchableSelect name="type" defaultValue="expense" className={inputClass}><option value="expense">{labels.typeLabels.expense}</option><option value="income">{labels.typeLabels.income}</option></SearchableSelect></Field>
      <Field label={labels.category}><SearchableSelect name="category" defaultValue="other" className={inputClass}>{Object.entries(labels.categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.date}><input type="date" name="date" defaultValue={getTodayInputValue()} className={inputClass} /></Field>
      <Field label={labels.baseAmount}><input type="number" step="0.01" name="baseAmount" className={inputClass} /></Field>
      <Field label={labels.taxPercentage}><input type="number" step="0.01" name="taxPercentage" className={inputClass} /></Field>
      <Field label={labels.taxAmount}><input type="number" step="0.01" name="taxAmount" className={inputClass} /></Field>
      <Field label={labels.amount}><input required type="number" step="0.01" name="totalAmount" className={inputClass} /></Field>
      <Field label={labels.currency}><input name="currency" defaultValue="EUR" className={inputClass} /></Field>
      <Field label={labels.notes} wide><textarea name="notes" rows={3} className={textareaClass} /></Field>
      <Footer save={labels.save} cancel={dashboard.animals.cancel} onClose={onClose} />
    </form>
  );
}

function TreatmentEditor({ locale, farmId, animalId, record, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; record: TreatmentWithMedication; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.healthModule;
  return (
    <OfflineActionForm action={updateTreatmentAction} operation="field.treatment.update" farmId={farmId} onQueued={onClose} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="health" recordId={{ name: 'treatmentId', value: record.id }}>
        <input type="hidden" name="animalId" value={record.animalId} />
      </DetailFields>
      <Field label={labels.fields.type}><SearchableSelect name="type" defaultValue={record.type} className={inputClass}>{treatmentTypes.map((type) => <option key={type} value={type}>{labels.typeLabels[type]}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.status}><SearchableSelect name="status" defaultValue={record.status} className={inputClass}><option value="completed">{labels.statusLabels.completed}</option><option value="scheduled">{labels.statusLabels.scheduled}</option><option value="cancelled">{labels.statusLabels.cancelled}</option></SearchableSelect></Field>
      <Field label={labels.fields.description} wide><input required name="description" defaultValue={record.description} className={inputClass} /></Field>
      <Field label={labels.fields.medication} wide><SearchableSelect name="medicationId" defaultValue={record.medicationId ?? ''} className={inputClass}><option value="">{labels.noMedication}</option>{record.medication ? <option value={record.medication.id}>{record.medication.name}</option> : null}</SearchableSelect></Field>
      <Field label={labels.fields.dosage}><input name="dosage" defaultValue={record.dosage ?? ''} className={inputClass} /></Field>
      <Field label={labels.fields.date}><input required type="date" name="treatmentDate" defaultValue={record.treatmentDate} className={inputClass} /></Field>
      <Field label={labels.fields.administeredBy}><input name="administeredBy" defaultValue={record.administeredBy ?? ''} className={inputClass} /></Field>
      <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} defaultValue={record.notes ?? ''} className={textareaClass} /></Field>
      <Footer save={labels.save} cancel={dashboard.animals.cancel} onClose={onClose} />
    </OfflineActionForm>
  );
}

function HeatEditor({ locale, farmId, animalId, record, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; record: HeatDetection; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.breedingModule;
  return (
    <OfflineActionForm action={updateHeatDetectionAction} operation="field.heat.update" farmId={farmId} onQueued={onClose} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="breeding" recordId={{ name: 'heatId', value: record.id }}><input type="hidden" name="animalId" value={record.animalId} /></DetailFields>
      <Field label={labels.fields.date}><input required type="date" name="detectionDate" defaultValue={record.detectionDate} className={inputClass} /></Field>
      <Field label={labels.fields.intensity}><SearchableSelect name="intensity" defaultValue={record.intensity} className={inputClass}><option value="weak">{labels.intensityLabels.weak}</option><option value="moderate">{labels.intensityLabels.moderate}</option><option value="strong">{labels.intensityLabels.strong}</option></SearchableSelect></Field>
      <Field label={labels.fields.method}><SearchableSelect name="method" defaultValue={record.method ?? 'visual'} className={inputClass}>{Object.entries(labels.heatMethodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} defaultValue={record.notes ?? ''} className={textareaClass} /></Field>
      <Footer save={labels.save} cancel={dashboard.animals.cancel} onClose={onClose} />
    </OfflineActionForm>
  );
}

function BreedingEditor({ locale, farmId, animalId, record, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; record: BreedingEventWithDetails; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.breedingModule;
  return (
    <OfflineActionForm action={updateBreedingEventAction} operation="field.breeding.update" farmId={farmId} onQueued={onClose} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="breeding" recordId={{ name: 'breedingEventId', value: record.id }}><input type="hidden" name="femaleId" value={record.femaleId} /></DetailFields>
      <Field label={labels.fields.method}><SearchableSelect name="method" defaultValue={record.method} className={inputClass}>{Object.entries(labels.methodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.status}><SearchableSelect name="status" defaultValue={record.status} className={inputClass}>{Object.entries(labels.statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.date}><input required type="date" name="eventDate" defaultValue={record.eventDate} className={inputClass} /></Field>
      <Field label={labels.fields.expectedBirth}><input type="date" name="expectedBirthDate" defaultValue={record.expectedBirthDate ?? ''} className={inputClass} /></Field>
      <Field label={labels.fields.externalSire}><input name="sireName" defaultValue={record.sireName ?? ''} className={inputClass} /></Field>
      <Field label={labels.fields.sireBreed}><SearchableSelect name="sireBreed" defaultValue={record.sireBreed ?? ''} className={inputClass} allowCustomValue><option value="">—</option>{Object.entries(labels.sireBreedOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.semenBatch}><input name="semenBatch" defaultValue={record.semenBatch ?? ''} className={inputClass} /></Field>
      <Field label={labels.fields.technician}><input name="technician" defaultValue={record.technician ?? ''} className={inputClass} /></Field>
      <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} defaultValue={record.notes ?? ''} className={textareaClass} /></Field>
      <Footer save={labels.save} cancel={dashboard.animals.cancel} onClose={onClose} />
    </OfflineActionForm>
  );
}

function BirthEditor({ locale, farmId, animalId, availableAnimals, record, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; availableAnimals: Animal[]; record: BirthWithDetails; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.breedingModule;
  return (
    <OfflineActionForm action={updateBirthAction} operation="field.birth.update" farmId={farmId} onQueued={onClose} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="breeding" recordId={{ name: 'birthId', value: record.id }}><input type="hidden" name="motherId" value={record.motherId} /></DetailFields>
      {record.breedingEventId ? <input type="hidden" name="breedingEventId" value={record.breedingEventId} /> : null}
      <Field label={labels.fields.date}><input required type="date" name="birthDate" defaultValue={record.birthDate} className={inputClass} /></Field>
      <Field label={labels.birthFields.birthTime}><input type="time" name="birthTime" defaultValue={record.birthTime ?? ''} className={inputClass} /></Field>
      <Field label={labels.birthFields.birthPlace}><input name="birthPlace" defaultValue={record.birthPlace ?? ''} maxLength={160} className={inputClass} /></Field>
      <Field label={labels.birthFields.difficulty}><SearchableSelect required name="deliveryDifficulty" defaultValue={record.deliveryDifficulty ?? 'unknown'} className={inputClass}>{Object.entries(labels.difficultyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.birthFields.intervention}><SearchableSelect name="deliveryIntervention" defaultValue={record.deliveryIntervention ?? (record.deliveryType === 'cesarean' ? 'cesarean' : record.deliveryType === 'assisted' ? 'assisted' : 'unknown')} className={inputClass}>{Object.entries(labels.interventionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.birthFields.veterinarian}><SearchableSelect required name="veterinarianAttended" defaultValue={record.veterinarianAttended == null ? '' : String(record.veterinarianAttended)} className={inputClass}><option value="">—</option><option value="true">{labels.yesNo.yes}</option><option value="false">{labels.yesNo.no}</option></SearchableSelect></Field>
      <BirthSireFields animals={availableAnimals} labels={labels} initialSireId={record.sireId ?? ''} initialSireName={record.sireName ?? ''} initialUnknown={record.sireStatus === 'unknown'} />
      <Field label={labels.fields.assistedBy}><input name="assistedBy" defaultValue={record.assistedBy ?? ''} className={inputClass} /></Field>
      <Field label={labels.fields.complications} wide><textarea name="complications" rows={2} defaultValue={record.complications ?? ''} className={textareaClass} /></Field>
      <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} defaultValue={record.notes ?? ''} className={textareaClass} /></Field>
      <BirthOffspringFields labels={labels} initial={record.offspring ?? []} editing />
      <Footer save={labels.save} cancel={dashboard.animals.cancel} onClose={onClose} />
    </OfflineActionForm>
  );
}

function GestationEditor({ locale, farmId, animalId, record, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; record: GestationEvent; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.breedingModule;
  return (
    <OfflineActionForm action={updateGestationEventAction} operation="field.gestation.update" farmId={farmId} onQueued={onClose} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="breeding" recordId={{ name: 'eventId', value: record.id }}><input type="hidden" name="animalId" value={record.animalId} /><input type="hidden" name="breedingEventId" value={record.breedingEventId ?? ''} /></DetailFields>
      <Field label={labels.fields.gestationType}><SearchableSelect name="eventType" defaultValue={record.eventType} className={inputClass}>{Object.entries(labels.gestationTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.date}><input required type="date" name="eventDate" defaultValue={record.eventDate} className={inputClass} /></Field>
      <Field label={labels.fields.outcome}><SearchableSelect name="outcome" defaultValue={record.outcome ?? ''} className={inputClass}><option value="">{labels.gestationOutcomeLabels.unknown}</option>{Object.entries(labels.gestationOutcomeLabels).filter(([value]) => value !== 'unknown').map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.pregnancyWeeks}><input type="number" min="0" max="52" step="1" name="pregnancyWeeks" defaultValue={record.details.pregnancyWeeks ? String(record.details.pregnancyWeeks) : ''} className={inputClass} /></Field>
      <Field label={labels.fields.treatment}><input name="treatment" defaultValue={record.details.treatment ? String(record.details.treatment) : ''} className={inputClass} /></Field>
      <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} defaultValue={record.notes ?? ''} className={textareaClass} /></Field>
      <Footer save={labels.save} cancel={dashboard.animals.cancel} onClose={onClose} />
    </OfflineActionForm>
  );
}

function WeightEditor({ locale, farmId, animalId, record, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; record: WeightRecord; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.weightModule;
  return (
    <OfflineActionForm action={updateWeightRecordAction} operation="field.weight.update" farmId={farmId} onQueued={onClose} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="weight" recordId={{ name: 'recordId', value: record.id }}><input type="hidden" name="animalId" value={record.animalId} /></DetailFields>
      <Field label={labels.fields.weightKg}><input required min="0" step="0.01" type="number" name="weightKg" defaultValue={record.weightKg} className={inputClass} /></Field>
      <Field label={labels.fields.weightDate}><input required type="date" name="weightDate" defaultValue={record.weightDate} className={inputClass} /></Field>
      <Field label={labels.fields.source}><SearchableSelect name="source" defaultValue={record.source} className={inputClass}>{Object.entries(labels.sourceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} defaultValue={record.notes ?? ''} className={textareaClass} /></Field>
      <Footer save={labels.saveWeight} cancel={dashboard.animals.cancel} onClose={onClose} />
    </OfflineActionForm>
  );
}

function TransactionEditor({ locale, farmId, animalId, record, dashboard, onClose }: { locale: Locale; farmId: string; animalId: string; record: Transaction; dashboard: DashboardLabels; onClose: () => void }) {
  const labels = dashboard.economy;
  return (
    <form action={updateTransactionAction} className="grid gap-4 md:grid-cols-2">
      <DetailFields locale={locale} farmId={farmId} animalId={animalId} tab="economy" recordId={{ name: 'transactionId', value: record.id }}><input type="hidden" name="contactId" value={record.contactId ?? ''} /></DetailFields>
      <Field label={labels.description} wide><input required name="description" defaultValue={record.description} className={inputClass} /></Field>
      <Field label={labels.type}><SearchableSelect name="type" defaultValue={record.type} className={inputClass}><option value="expense">{labels.typeLabels.expense}</option><option value="income">{labels.typeLabels.income}</option></SearchableSelect></Field>
      <Field label={labels.status}><SearchableSelect name="status" defaultValue={record.status} className={inputClass}>{Object.entries(labels.statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.category}><SearchableSelect name="category" defaultValue={record.category} className={inputClass}>{Object.entries(labels.categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect></Field>
      <Field label={labels.date}><input type="date" name="date" defaultValue={record.date ?? ''} className={inputClass} /></Field>
      <Field label={labels.baseAmount}><input type="number" step="0.01" name="baseAmount" defaultValue={record.baseAmount ?? ''} className={inputClass} /></Field>
      <Field label={labels.taxPercentage}><input type="number" step="0.01" name="taxPercentage" defaultValue={record.taxPercentage ?? ''} className={inputClass} /></Field>
      <Field label={labels.taxAmount}><input type="number" step="0.01" name="taxAmount" defaultValue={record.taxAmount ?? ''} className={inputClass} /></Field>
      <Field label={labels.amount}><input required type="number" step="0.01" name="totalAmount" defaultValue={record.totalAmount} className={inputClass} /></Field>
      <Field label={labels.currency}><input name="currency" defaultValue={record.currency} className={inputClass} /></Field>
      <Field label={labels.notes} wide><textarea name="notes" rows={3} defaultValue={record.notes ?? ''} className={textareaClass} /></Field>
      <Footer save={labels.saveChanges} cancel={dashboard.animals.cancel} onClose={onClose} />
    </form>
  );
}
