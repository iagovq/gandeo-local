'use client';

import { useId, useState } from 'react';
import type { ReactNode } from 'react';

import {
  createBirthAction,
  createGestationEventAction,
  createBreedingEventAction,
  createHeatDetectionAction,
  updateBirthAction,
  updateBreedingEventAction,
  updateGestationEventAction,
  updateHeatDetectionAction,
} from '@/app/dashboard/actions';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { DashboardPagination } from '@/components/dashboard/DashboardPagination';
import { BirthOffspringFields } from '@/components/dashboard/reproduction/BirthOffspringFields';
import { BirthSireFields } from '@/components/dashboard/reproduction/BirthSireFields';
import { useFarmAccess } from '@/components/dashboard/FarmAccessContext';
import { OfflineActionForm } from '@/components/offline/OfflineActionForm';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type {
  BreedingEventWithDetails,
  BirthWithDetails,
  HeatDetection,
  ReproductionSummary,
} from '@/lib/domain/reproduction/reproduction.types';
import type { GestationEvent } from '@/lib/domain/reproduction/gestation-event.types';
import type { Locale } from '@/lib/i18n/config';
import { formatShortDate, getTodayInputValue } from '@/lib/i18n/date';
import type { Messages } from '@/lib/i18n/request';

type BreedingLabels = Messages['dashboard']['breedingModule'];
type ModalState =
  | { type: 'choose'; record?: never }
  | { type: 'heat'; record?: HeatDetection }
  | { type: 'breeding'; record?: BreedingEventWithDetails }
  | { type: 'birth'; record?: BirthWithDetails }
  | { type: 'gestation'; record?: GestationEvent }
  | null;

const pageSize = 5;

function addDays(date: string, days: number) {
  const next = new Date(`${date}T00:00:00`);
  next.setDate(next.getDate() + days);
  return next.toISOString().split('T')[0];
}

function formatDate(dateStr: string, locale: Locale) {
  return formatShortDate(dateStr, locale);
}

export function BreedingPanel({
  locale,
  farmId,
  animals,
  breedingEvents,
  births,
  heatDetections,
  gestationEvents,
  summary,
  labels,
  message,
  error,
}: {
  locale: Locale;
  farmId: string;
  animals: Animal[];
  breedingEvents: BreedingEventWithDetails[];
  births: BirthWithDetails[];
  heatDetections: HeatDetection[];
  gestationEvents: GestationEvent[];
  summary: ReproductionSummary;
  labels: BreedingLabels;
  message?: string;
  error?: string;
}) {
  const { canEditFarmData } = useFarmAccess();
  const [activeTab, setActiveTab] = useState<'events' | 'births' | 'heats' | 'gestation'>('events');
  const [modal, setModal] = useState<ModalState>(null);
  const [eventDate, setEventDate] = useState(getTodayInputValue());
  const [eventsPage, setEventsPage] = useState(1);
  const [birthsPage, setBirthsPage] = useState(1);
  const [heatsPage, setHeatsPage] = useState(1);
  const [gestationPage, setGestationPage] = useState(1);

  const females = animals.filter((animal) => animal.sex === 'female' && (animal.status === 'active' || (modal?.record && ('motherId' in modal.record ? modal.record.motherId : 'femaleId' in modal.record ? modal.record.femaleId : modal.record.animalId) === animal.id)));
  const males = animals.filter((animal) => animal.sex === 'male' && (animal.status === 'active' || (modal?.record && 'sireId' in modal.record && modal.record.sireId === animal.id)));
  const successMessage = message ? labels.messages[message as keyof typeof labels.messages] : null;
  const errorMessage = error ? labels.errors[error as keyof typeof labels.errors] ?? labels.errors.generic : null;
  const eventTotalPages = Math.max(1, Math.ceil(breedingEvents.length / pageSize));
  const birthTotalPages = Math.max(1, Math.ceil(births.length / pageSize));
  const heatTotalPages = Math.max(1, Math.ceil(heatDetections.length / pageSize));
  const gestationTotalPages = Math.max(1, Math.ceil(gestationEvents.length / pageSize));
  const safeEventsPage = Math.min(eventsPage, eventTotalPages);
  const safeBirthsPage = Math.min(birthsPage, birthTotalPages);
  const safeHeatsPage = Math.min(heatsPage, heatTotalPages);
  const safeGestationPage = Math.min(gestationPage, gestationTotalPages);
  const visibleEvents = breedingEvents.slice((safeEventsPage - 1) * pageSize, safeEventsPage * pageSize);
  const visibleBirths = births.slice((safeBirthsPage - 1) * pageSize, safeBirthsPage * pageSize);
  const visibleHeats = heatDetections.slice((safeHeatsPage - 1) * pageSize, safeHeatsPage * pageSize);
  const visibleGestationEvents = gestationEvents.slice((safeGestationPage - 1) * pageSize, safeGestationPage * pageSize);

  return (
    <div data-liquid-surface className="gandeo-surface liquid-surface gandeo-copy-safe flex h-full min-h-[25rem] flex-col rounded-2xl p-4 md:p-5">
      <div className="flex flex-col gap-3 border-b border-border pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-foreground">{labels.title}</h3>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">{labels.subtitle}</p>
          </div>
          {canEditFarmData ? <div className="min-w-0 lg:shrink-0">
            <IconButton label={labels.registerEvent} onClick={() => setModal({ type: 'choose' })} />
          </div> : null}
        </div>

        <div className="gandeo-control-surface grid min-w-0 grid-cols-3 gap-2 p-1">
          <Kpi value={summary.confirmedPregnancies} label={labels.kpis.pregnancies} />
          <Kpi value={summary.upcomingExpectedBirths} label={labels.kpis.upcomingBirths} />
          <Kpi value={summary.totalBirthsThisYear} label={labels.kpis.birthsYear} />
        </div>
      </div>

      {successMessage ? <Notice tone="success">{successMessage}</Notice> : null}
      {errorMessage ? <Notice tone="error">{errorMessage}</Notice> : null}

      <div className="gandeo-control-surface mt-4 grid min-w-0 grid-cols-4 gap-1 rounded-2xl border border-border bg-background p-1">
        {(['events', 'births', 'heats', 'gestation'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`gandeo-touch-target min-h-11 min-w-0 rounded-xl px-2 text-[11px] font-semibold transition-colors sm:px-3 sm:text-xs ${activeTab === tab ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}
          >
            {labels.tabs[tab]}
          </button>
        ))}
      </div>

      <div className="mt-4 flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        {activeTab === 'events' ? (
          breedingEvents.length === 0 ? <Empty text={labels.emptyEvents} /> : (
            <>
              <div key={`breeding-events-page-${safeEventsPage}`} className="gandeo-pagination-page flex min-h-0 flex-col gap-2">
                {visibleEvents.map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => { if (!canEditFarmData) return;
                      setEventDate(event.eventDate);
                      setModal({ type: 'breeding', record: event });
                    }}
                    className="w-full rounded-xl border border-border bg-background p-3 text-left transition hover:-translate-y-0.5 hover:border-primary/40 hover:bg-muted/40 hover:shadow-sm"
                  >
                    <p className="text-sm font-semibold text-foreground">
                      {event.female?.earTag ?? '?'} {event.female?.name ? `(${event.female.name})` : ''}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {labels.methodLabels[event.method]} · {formatDate(event.eventDate, locale)}
                      {event.expectedBirthDate ? ` · ${labels.expectedBirth}: ${formatDate(event.expectedBirthDate, locale)}` : ''}
                    </p>
                  </button>
                ))}
              </div>
              <DashboardPagination page={safeEventsPage} totalPages={eventTotalPages} onPageChange={setEventsPage} labels={labels.pagination} className="mt-auto" />
            </>
          )
        ) : activeTab === 'births' ? (
          births.length === 0 ? <Empty text={labels.emptyBirths} /> : (
            <>
              <div key={`breeding-births-page-${safeBirthsPage}`} className="gandeo-pagination-page flex min-h-0 flex-col gap-2">
                {visibleBirths.map((birth) => (
                  <button
                    key={birth.id}
                    type="button"
                    onClick={() => { if (canEditFarmData) setModal({ type: 'birth', record: birth }); }}
                    className="w-full rounded-xl border border-border bg-background p-3 text-left transition hover:-translate-y-0.5 hover:border-primary/40 hover:bg-muted/40 hover:shadow-sm"
                  >
                    <p className="text-sm font-semibold text-foreground">
                      {labels.mother}: {birth.mother?.earTag ?? '?'} {birth.mother?.name ? `(${birth.mother.name})` : ''}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDate(birth.birthDate, locale)}
                      {birth.birthTime ? ` · ${birth.birthTime.slice(0, 5)}` : ''}
                      {birth.deliveryDifficulty ? ` · ${labels.difficultyLabels[birth.deliveryDifficulty]}` : ` · ${labels.deliveryLabels[birth.deliveryType]}`}
                      {birth.veterinarianAttended == null ? '' : ` · ${labels.birthFields.veterinarian}: ${birth.veterinarianAttended ? labels.yesNo.yes : labels.yesNo.no}`}
                      {birth.birthPlace ? ` · ${birth.birthPlace}` : ''}
                    </p>
                    <p className="mt-1 text-xs text-foreground">
                      {labels.birthFields.sire}: {birth.sireStatus === 'unknown' ? labels.birthFields.sireUnknown : birth.sire?.earTag ?? birth.sireEarTag ?? birth.sireName ?? '—'}
                    </p>
                    {birth.offspring?.length ? <p className="mt-1 text-xs text-foreground">{birth.offspring.map((calf) => {
                      const calfLabel = calf.animal?.earTag ?? labels.birthFields.pendingTag;
                      const sex = labels.calvesSexLabels[calf.sex as keyof typeof labels.calvesSexLabels] ?? calf.sex;
                      const outcome = labels.calvesOutcomeLabels[calf.outcome];
                      const suckling = calf.sucklingStatus ? labels.sucklingLabels[calf.sucklingStatus] : null;
                      return [calfLabel, sex, outcome, suckling, calf.weightKg == null ? null : `${calf.weightKg} kg`].filter(Boolean).join(' · ');
                    }).join(' | ')}</p> : null}
                    {birth.metrics ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {[birth.metrics.motherParity == null ? null : `${labels.birthFields.motherParity}: ${birth.metrics.motherParity}`,
                          birth.metrics.intercalvingDays == null ? null : `${labels.birthFields.intercalving}: ${birth.metrics.intercalvingDays} ${labels.birthFields.dayUnit}`,
                          birth.metrics.motherAgeMonths == null ? null : `${labels.birthFields.motherAge}: ${birth.metrics.motherAgeMonths} ${labels.birthFields.monthUnit}`,
                          birth.metrics.sireBirthCount == null ? null : `${labels.birthFields.sireBirthCount}: ${birth.metrics.sireBirthCount}`]
                          .filter(Boolean).join(' · ')}
                      </p>
                    ) : null}
                  </button>
                ))}
              </div>
              <DashboardPagination page={safeBirthsPage} totalPages={birthTotalPages} onPageChange={setBirthsPage} labels={labels.pagination} className="mt-auto" />
            </>
          )
        ) : activeTab === 'heats' && heatDetections.length === 0 ? (
          <Empty text={labels.emptyHeats} />
        ) : activeTab === 'heats' ? (
          <>
            <div key={`breeding-heats-page-${safeHeatsPage}`} className="gandeo-pagination-page flex min-h-0 flex-col gap-2">
              {visibleHeats.map((heat) => (
                <button
                  key={heat.id}
                  type="button"
                  onClick={() => { if (canEditFarmData) setModal({ type: 'heat', record: heat }); }}
                  className="w-full rounded-xl border border-border bg-background p-3 text-left transition hover:-translate-y-0.5 hover:border-primary/40 hover:bg-muted/40 hover:shadow-sm"
                >
                  <p className="text-sm font-semibold text-foreground">{labels.heatDetected}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {labels.intensityLabels[heat.intensity]} · {formatDate(heat.detectionDate, locale)}
                  </p>
                </button>
              ))}
            </div>
            <DashboardPagination page={safeHeatsPage} totalPages={heatTotalPages} onPageChange={setHeatsPage} labels={labels.pagination} className="mt-auto" />
          </>
        ) : activeTab === 'gestation' ? (
          <GestationHistory
            labels={labels}
            locale={locale}
            events={visibleGestationEvents}
            canEdit={canEditFarmData}
            page={safeGestationPage}
            totalPages={gestationTotalPages}
            onPageChange={setGestationPage}
            onSelect={(event) => setModal({ type: 'gestation', record: event })}
          />
        ) : null}
      </div>

      {canEditFarmData && modal ? (
        <Modal
          key={modal.type}
          title={modal.type === 'choose' ? labels.registerEvent : modal.type === 'heat' ? labels.newHeat : modal.type === 'breeding' ? labels.newBreeding : modal.type === 'birth' ? labels.newBirth : labels.newGestation}
          closeLabel={labels.close}
          onClose={() => setModal(null)}
        >
          {modal.type === 'choose' ? (
            <div>
              <p className="mb-4 text-sm text-muted-foreground">{labels.eventPrompt}</p>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                {([
                  { type: 'heat', label: labels.addHeat },
                  { type: 'breeding', label: labels.addBreeding },
                  { type: 'birth', label: labels.addBirth },
                  { type: 'gestation', label: labels.addGestation },
                ] as const).map(({ type, label }) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => { setEventDate(getTodayInputValue()); setModal({ type }); }}
                    className="gandeo-touch-target min-w-0 rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:border-primary hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="block text-base font-semibold text-foreground">{label}</span>
                    <span className="mt-1 block text-sm leading-5 text-muted-foreground">{labels.eventDescriptions[type]}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : modal.type === 'heat' ? (
            <OfflineActionForm
              action={modal.record ? updateHeatDetectionAction : createHeatDetectionAction}
              operation={modal.record ? 'field.heat.update' : 'field.heat.create'}
              farmId={farmId}
              onQueued={() => setModal(null)}
              className="grid gap-4 md:grid-cols-2"
            >
              <Hidden locale={locale} farmId={farmId} />
              {modal.record ? <input type="hidden" name="heatId" value={modal.record.id} /> : null}
              <Field label={labels.fields.female}><AnimalSelect animals={females} placeholder={labels.fields.selectFemale} name="animalId" defaultValue={modal.record?.animalId} /></Field>
              <Field label={labels.fields.date}><input required type="date" name="detectionDate" defaultValue={modal.record?.detectionDate ?? getTodayInputValue()} className={inputClass} /></Field>
              <Field label={labels.fields.intensity}>
                <SearchableSelect name="intensity" defaultValue={modal.record?.intensity ?? 'moderate'} className={inputClass}>
                  <option value="weak">{labels.intensityLabels.weak}</option>
                  <option value="moderate">{labels.intensityLabels.moderate}</option>
                  <option value="strong">{labels.intensityLabels.strong}</option>
                </SearchableSelect>
              </Field>
              <Field label={labels.fields.method}>
                <SearchableSelect name="method" defaultValue={modal.record?.method ?? 'visual'} className={inputClass}>
                  <option value="visual">{labels.heatMethodLabels.visual}</option>
                  <option value="teaser">{labels.heatMethodLabels.teaser}</option>
                  <option value="sensor">{labels.heatMethodLabels.sensor}</option>
                  <option value="other">{labels.heatMethodLabels.other}</option>
                </SearchableSelect>
              </Field>
              <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} defaultValue={modal.record?.notes ?? ''} className={textareaClass} /></Field>
              <Submit label={labels.save} />
            </OfflineActionForm>
          ) : modal.type === 'breeding' ? (
            <OfflineActionForm
              action={modal.record ? updateBreedingEventAction : createBreedingEventAction}
              operation={modal.record ? 'field.breeding.update' : 'field.breeding.create'}
              farmId={farmId}
              onQueued={() => setModal(null)}
              className="grid gap-4 md:grid-cols-2"
            >
              <Hidden locale={locale} farmId={farmId} />
              {modal.record ? <input type="hidden" name="breedingEventId" value={modal.record.id} /> : null}
              <Field label={labels.fields.female}><AnimalSelect animals={females} placeholder={labels.fields.selectFemale} name="femaleId" defaultValue={modal.record?.femaleId} /></Field>
              <Field label={labels.fields.method}>
                <SearchableSelect name="method" defaultValue={modal.record?.method ?? 'ai'} className={inputClass}>
                  <option value="ai">{labels.methodLabels.ai}</option>
                  <option value="natural">{labels.methodLabels.natural}</option>
                  <option value="embryo_transfer">{labels.methodLabels.embryo_transfer}</option>
                  <option value="other">{labels.methodLabels.other}</option>
                </SearchableSelect>
              </Field>
              <Field label={labels.fields.date}><input required type="date" name="eventDate" value={eventDate} onChange={(event) => setEventDate(event.target.value)} className={inputClass} /></Field>
              <Field label={labels.fields.expectedBirth}><input type="date" name="expectedBirthDate" key={`expected-${eventDate}`} defaultValue={modal.record?.expectedBirthDate ?? addDays(eventDate, 283)} className={inputClass} /></Field>
              <Field label={labels.fields.sire}><AnimalSelect animals={males} placeholder={labels.fields.selectSire} name="sireId" required={false} defaultValue={modal.record?.sireId} /></Field>
              <Field label={labels.fields.externalSire}><input name="sireName" defaultValue={modal.record?.sireName ?? ''} className={inputClass} /></Field>
              <details className="rounded-xl border border-border p-3 md:col-span-2" open={Boolean(modal.record?.semenBatch || modal.record?.technician || modal.record?.notes)}>
                <summary className="cursor-pointer text-sm font-semibold text-foreground">{labels.optionalDetails}</summary>
                <div className="mt-3 grid gap-4 md:grid-cols-2">
              <Field label={labels.fields.sireBreed}>
                <SearchableSelect name="sireBreed" allowCustomValue defaultValue={modal.record?.sireBreed} className={inputClass}>
                  {Object.entries(labels.sireBreedOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </SearchableSelect>
              </Field>
              <Field label={labels.fields.semenBatch}><input name="semenBatch" defaultValue={modal.record?.semenBatch ?? ''} className={inputClass} /></Field>
              <Field label={labels.fields.technician}><input name="technician" defaultValue={modal.record?.technician ?? ''} className={inputClass} /></Field>
              <Field label={labels.fields.status}>
                <SearchableSelect name="status" defaultValue={modal.record?.status ?? 'pending'} className={inputClass}>
                  <option value="pending">{labels.statusLabels.pending}</option>
                  <option value="confirmed">{labels.statusLabels.confirmed}</option>
                  <option value="failed">{labels.statusLabels.failed}</option>
                  <option value="unknown">{labels.statusLabels.unknown}</option>
                </SearchableSelect>
              </Field>
              <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} defaultValue={modal.record?.notes ?? ''} className={textareaClass} /></Field>
                </div>
              </details>
              <Submit label={labels.save} />
            </OfflineActionForm>
          ) : modal.type === 'gestation' ? (
            <>
            {/* create form uses action={createGestationEventAction}; edit uses the validated update action */}
            <OfflineActionForm
              action={modal.record ? updateGestationEventAction : createGestationEventAction}
              operation={modal.record ? 'field.gestation.update' : 'field.gestation.create'}
              farmId={farmId}
              onQueued={() => setModal(null)}
              className="grid gap-4"
            >
              <Hidden locale={locale} farmId={farmId} />
              {modal.record ? <input type="hidden" name="eventId" value={modal.record.id} /> : null}
              <Field label={labels.fields.female}><AnimalSelect animals={females} placeholder={labels.fields.selectFemale} name="animalId" defaultValue={modal.record?.animalId} /></Field>
              <Field label={labels.fields.gestationType}>
                <SearchableSelect name="eventType" defaultValue={modal.record?.eventType ?? 'other'} className={inputClass}>
                  {Object.entries(labels.gestationTypeLabels).map(([value, label]) => <option key={value} value={value}>{String(label)}</option>)}
                </SearchableSelect>
              </Field>
              <Field label={labels.fields.date}><input required type="date" name="eventDate" defaultValue={modal.record?.eventDate ?? getTodayInputValue()} className={inputClass} /></Field>
              <Field label={labels.fields.outcome}>
                <SearchableSelect name="outcome" defaultValue={modal.record?.outcome ?? ''} className={inputClass}>
                  <option value="">{labels.gestationOutcomeLabels.unknown}</option>
                  {Object.entries(labels.gestationOutcomeLabels).filter(([key]) => key !== 'unknown').map(([value, label]) => <option key={value} value={value}>{String(label)}</option>)}
                </SearchableSelect>
              </Field>
              <Field label={labels.fields.pregnancyWeeks}>
                <input
                  type="number"
                  min="0"
                  max="52"
                  step="1"
                  name="pregnancyWeeks"
                  defaultValue={modal.record?.details?.pregnancyWeeks ? String(modal.record.details.pregnancyWeeks) : ''}
                  className={inputClass}
                />
              </Field>
              <Field label={labels.fields.treatment}>
                <input
                  name="treatment"
                  defaultValue={modal.record?.details?.treatment ? String(modal.record.details.treatment) : ''}
                  className={inputClass}
                />
              </Field>
              <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} defaultValue={modal.record?.notes ?? ''} className={textareaClass} /></Field>
              <Submit label={labels.save} />
            </OfflineActionForm>
            </>
          ) : (
            <OfflineActionForm
              action={modal.record ? updateBirthAction : createBirthAction}
              operation={modal.record ? 'field.birth.update' : 'field.birth.create'}
              farmId={farmId}
              onQueued={() => setModal(null)}
              className="grid gap-4 md:grid-cols-2"
            >
              <Hidden locale={locale} farmId={farmId} />
              {modal.record ? <input type="hidden" name="birthId" value={modal.record.id} /> : null}
              <Field label={labels.fields.mother}><AnimalSelect animals={females} placeholder={labels.fields.selectMother} pendingLabel={labels.birthFields.pendingTag} name="motherId" defaultValue={modal.record?.motherId} /></Field>
              <Field label={labels.fields.date}><input required type="date" name="birthDate" defaultValue={modal.record?.birthDate ?? getTodayInputValue()} className={inputClass} /></Field>
              <Field label={labels.birthFields.difficulty}>
                <SearchableSelect required name="deliveryDifficulty" defaultValue={modal.record?.deliveryDifficulty ?? 'unknown'} className={inputClass}>
                  {Object.entries(labels.difficultyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </SearchableSelect>
              </Field>
              <Field label={labels.birthFields.intervention}>
                <SearchableSelect name="deliveryIntervention" defaultValue={modal.record?.deliveryIntervention ?? (modal.record?.deliveryType === 'cesarean' ? 'cesarean' : modal.record?.deliveryType === 'assisted' ? 'assisted' : modal.record ? 'unknown' : 'none')} className={inputClass}>
                  {Object.entries(labels.interventionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </SearchableSelect>
              </Field>
              <Field label={labels.birthFields.veterinarian}>
                <SearchableSelect required name="veterinarianAttended" defaultValue={modal.record?.veterinarianAttended == null ? '' : String(modal.record.veterinarianAttended)} className={inputClass}>
                  <option value="">—</option>
                  <option value="true">{labels.yesNo.yes}</option>
                  <option value="false">{labels.yesNo.no}</option>
                </SearchableSelect>
              </Field>
              <BirthSireFields
                animals={males}
                labels={labels}
                initialSireId={modal.record?.sireId ?? ''}
                initialSireName={modal.record?.sireName ?? ''}
                initialUnknown={modal.record?.sireStatus === 'unknown'}
              />
              <details className="rounded-xl border border-border p-3 md:col-span-2" open={Boolean(modal.record?.birthTime || modal.record?.birthPlace || modal.record?.assistedBy || modal.record?.complications || modal.record?.notes)}>
                <summary className="cursor-pointer text-sm font-semibold text-foreground">{labels.optionalDetails}</summary>
                <div className="mt-3 grid gap-4 md:grid-cols-2">
              <Field label={labels.birthFields.birthTime}><input type="time" name="birthTime" defaultValue={modal.record?.birthTime ?? ''} className={inputClass} /></Field>
              <Field label={labels.birthFields.birthPlace}><input name="birthPlace" defaultValue={modal.record?.birthPlace ?? ''} maxLength={160} className={inputClass} /></Field>
              <Field label={labels.fields.assistedBy}><input name="assistedBy" defaultValue={modal.record?.assistedBy ?? ''} className={inputClass} /></Field>
              <Field label={labels.fields.complications} wide><textarea name="complications" rows={2} defaultValue={modal.record?.complications ?? ''} className={textareaClass} /></Field>
              <Field label={labels.fields.notes} wide><textarea name="notes" rows={3} defaultValue={modal.record?.notes ?? ''} className={textareaClass} /></Field>
                </div>
              </details>
              {modal.record?.breedingEventId ? <input type="hidden" name="breedingEventId" value={modal.record.breedingEventId} /> : null}
              <BirthOffspringFields labels={labels} initial={modal.record?.offspring ?? []} editing={Boolean(modal.record)} />
              <Submit label={labels.save} />
            </OfflineActionForm>
          )}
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
  placeholder,
  name,
  required = true,
  defaultValue,
  pendingLabel = '',
}: {
  animals: Animal[];
  placeholder: string;
  name: string;
  required?: boolean;
  defaultValue?: string | null;
  pendingLabel?: string;
}) {
  return (
    <SearchableSelect name={name} required={required} defaultValue={defaultValue} className={inputClass}>
      <option value="">{placeholder}</option>
      {animals.map((animal) => (
        <option key={animal.id} value={animal.id}>
          {animal.earTag ?? pendingLabel}{animal.name ? ` · ${animal.name}` : ''}
        </option>
      ))}
    </SearchableSelect>
  );
}

function Modal({ title, children, onClose, closeLabel }: { title: string; children: ReactNode; onClose: () => void; closeLabel: string }) {
  const headingId = useId();

  return (
    <ModalDialog labelledBy={headingId} onClose={onClose} panelClassName="max-w-2xl p-5">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h3 id={headingId} className="text-xl font-bold text-foreground">{title}</h3>
        <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full border border-border bg-muted text-lg font-semibold text-muted-foreground hover:text-foreground" aria-label={closeLabel}>×</button>
      </div>
      {children}
    </ModalDialog>
  );
}

function IconButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="gandeo-touch-target min-h-11 min-w-0 w-full rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90">+ {label}</button>;
}

function Kpi({ value, label }: { value: number; label: string }) {
  return <div className="min-w-0 rounded-xl border border-border bg-background px-2 py-3 text-center sm:px-4"><div className="text-xl font-extrabold text-foreground">{value}</div><div className="mt-1 break-words text-[10px] font-semibold uppercase leading-3 tracking-[0.04em] text-muted-foreground sm:tracking-[0.08em]">{label}</div></div>;
}

function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={wide ? 'block md:col-span-2' : 'block'}><span className="mb-2 block text-sm font-medium text-foreground">{label}</span>{children}</label>;
}

function Submit({ label }: { label: string }) {
  return <button className="h-11 w-fit rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground md:col-span-2">{label}</button>;
}

function Notice({ children, tone }: { children: ReactNode; tone: 'success' | 'error' }) {
  return <p className={`mt-4 rounded-2xl border px-4 py-3 text-sm font-medium ${tone === 'success' ? 'border-accent/30 bg-success-muted text-primary' : 'border-danger/30 bg-danger-muted text-danger'}`}>{children}</p>;
}

function GestationHistory({
  labels,
  locale,
  events,
  canEdit,
  page,
  totalPages,
  onPageChange,
  onSelect,
}: {
  labels: BreedingLabels;
  locale: Locale;
  events: GestationEvent[];
  canEdit: boolean;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onSelect: (event: GestationEvent) => void;
}) {
  return (
    <div className="min-w-0 flex min-h-0 flex-1 flex-col pt-1">
      <p className="mb-3 text-xs font-bold uppercase tracking-[0.12em] text-primary">{labels.gestationTitle}</p>
      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">{labels.emptyGestationEvents}</p>
      ) : (
        <>
          <div key={`breeding-gestation-page-${page}`} className="min-h-0 flex-1 space-y-2">
            <div className="gandeo-pagination-page space-y-2">
              {events.map((event) => (
                <button key={event.id} type="button" onClick={() => { if (canEdit) onSelect(event); }} disabled={!canEdit} className="flex w-full min-w-0 flex-col gap-1 rounded-xl border border-border bg-background p-3 text-left text-xs transition hover:border-primary/40 hover:bg-muted/40 disabled:cursor-default sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <span className="min-w-0 font-semibold text-foreground">{event.animalLabel ?? labels.fields.female}</span>
                  <span className="min-w-0 break-words text-left text-muted-foreground sm:text-right">{labels.gestationTypeLabels[event.eventType]} · {formatDate(event.eventDate, locale)}{event.outcome ? ` · ${labels.gestationOutcomeLabels[event.outcome]}` : ''}</span>
                </button>
              ))}
            </div>
          </div>
          <DashboardPagination page={page} totalPages={totalPages} onPageChange={onPageChange} labels={labels.pagination} className="mt-auto" />
        </>
      )}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="text-sm text-muted-foreground">{text}</p>;
}
