'use client';

import { useState } from 'react';
import { ClipboardPenLine, X } from 'lucide-react';

import { OfflineActionForm } from '@/components/offline/OfflineActionForm';
import { createCuadernoActivityAction } from '@/app/dashboard/actions';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { getTodayInputValue } from '@/lib/i18n/date';
import type { Locale } from '@/lib/i18n/config';
import type { Lot } from '@/lib/domain/lots/lot.types';
import type { OperationalUnit, PastureSector } from '@/lib/domain/operations/operations.types';
import type { Pasture } from '@/lib/domain/pastures/pasture.types';
import type { FieldEvidenceDocumentCandidate } from '@/lib/domain/evidence/evidence.service';
import { CUADERNO_ACTIVITY_TYPES, CUADERNO_INCIDENT_CATEGORIES, type CuadernoActivityType } from '@/lib/domain/cuaderno/cuaderno-activity';
import { PastureField, pastureFieldClass, pastureTextareaClass, type PastureLabels } from '@/components/dashboard/PastureFormFields';

type CuadernoActivityLauncherProps = {
  locale: Locale;
  farmId: string;
  labels: PastureLabels;
  eyebrow: string;
  title: string;
  text: string;
  buttonLabel: string;
  operationalUnits: OperationalUnit[];
  sectors: PastureSector[];
  lots: Lot[];
  evidenceDocuments: FieldEvidenceDocumentCandidate[];
  pastures?: Pasture[];
  pastureId?: string | null;
};

export function CuadernoActivityLauncher({
  locale,
  farmId,
  labels,
  eyebrow,
  title,
  text,
  buttonLabel,
  operationalUnits,
  sectors,
  lots,
  evidenceDocuments,
  pastures = [],
  pastureId = null,
}: CuadernoActivityLauncherProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button type="button" data-cuaderno-activity-trigger onClick={() => setIsOpen(true)} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary">
        <ClipboardPenLine className="h-4 w-4" aria-hidden="true" />
        {buttonLabel}
      </button>
      {isOpen ? (
        <ModalDialog labelledBy="cuaderno-activity-title" onClose={() => setIsOpen(false)} panelClassName="max-w-3xl">
          <header className="flex items-start justify-between gap-4 border-b border-border p-5">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><ClipboardPenLine className="h-5 w-5" aria-hidden="true" /></span>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{eyebrow}</p>
                <h2 id="cuaderno-activity-title" className="mt-1 text-xl font-bold text-foreground sm:text-2xl">{title}</h2>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{text}</p>
              </div>
            </div>
            <button type="button" onClick={() => setIsOpen(false)} className="gandeo-touch-target flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted/50 text-muted-foreground transition hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-primary" aria-label={labels.close}>
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>
          <CuadernoActivityForm locale={locale} farmId={farmId} labels={labels} operationalUnits={operationalUnits} sectors={sectors} lots={lots} evidenceDocuments={evidenceDocuments} pastures={pastures} pastureId={pastureId} />
        </ModalDialog>
      ) : null}
    </>
  );
}

export function CuadernoActivityForm({ locale, farmId, labels, operationalUnits, sectors, lots, evidenceDocuments, pastures = [], pastureId = null }: { locale: Locale; farmId: string; labels: PastureLabels; operationalUnits: OperationalUnit[]; sectors: PastureSector[]; lots: Lot[]; evidenceDocuments: FieldEvidenceDocumentCandidate[]; pastures?: Pasture[]; pastureId?: string | null }) {
  const [activityType, setActivityType] = useState<CuadernoActivityType>('grazing');
  const isIncident = activityType === 'incident';
  const isMowing = activityType === 'mowing';

  return (
    <OfflineActionForm farmId={farmId} operation="field.cuaderno.create" action={createCuadernoActivityAction} className="grid max-h-[min(78dvh,52rem)] gap-4 overflow-y-auto p-5 sm:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="farmId" value={farmId} />
      <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:col-span-2">
        <p className="text-sm font-bold text-foreground">{labels.activityType}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{labels.activityHelp}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {CUADERNO_ACTIVITY_TYPES.map((type) => (
            <label key={type} className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 text-sm transition ${activityType === type ? 'border-primary bg-primary/10' : 'border-border bg-background hover:border-primary/40'}`}>
              <input type="radio" name="activityType" value={type} checked={activityType === type} onChange={() => setActivityType(type)} className="mt-1 h-4 w-4 accent-primary" />
              <span className="min-w-0"><span className="block font-bold text-foreground">{activityTypeLabel(type, labels)}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{activityTypeHelp(type, labels)}</span></span>
            </label>
          ))}
        </div>
      </div>
      <PastureField label={labels.unitName}><SearchableSelect required name="operationalUnitId" className={pastureFieldClass}>{operationalUnits.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</SearchableSelect></PastureField>
      <PastureField label={labels.parcel}><SearchableSelect name="pastureId" defaultValue={pastureId ?? ''} className={pastureFieldClass}><option value="">{labels.noPasture}</option>{pastures.map((pasture) => <option key={pasture.id} value={pasture.id}>{pasture.name}</option>)}</SearchableSelect></PastureField>
      <PastureField label={labels.activityDate}><input required type="date" name="activityDate" defaultValue={getTodayInputValue()} className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.sector}><SearchableSelect name="sectorId" className={pastureFieldClass}><option value="">{labels.noSector}</option>{sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}</SearchableSelect></PastureField>
      <PastureField label={labels.lot}><SearchableSelect name="lotId" className={pastureFieldClass}><option value="">{labels.chooseLot}</option>{lots.map((lot) => <option key={lot.id} value={lot.id}>{lot.name}</option>)}</SearchableSelect></PastureField>
      {isMowing ? <MowingQuickFields labels={labels} /> : null}
      {isIncident ? <IncidentFields labels={labels} /> : null}
      <PastureField label={labels.notes} wide><textarea name="notes" rows={3} className={pastureTextareaClass} placeholder={labels.activityNotesPlaceholder} /></PastureField>
      <FieldEvidenceFields labels={labels} documents={evidenceDocuments} />
      <div className="rounded-2xl border border-border bg-background p-4 text-xs leading-5 text-muted-foreground sm:col-span-2">{labels.activitySaveHelp}</div>
      <div className="border-t border-border pt-4 sm:col-span-2"><button type="submit" className="h-11 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground">{labels.saveActivity}</button></div>
    </OfflineActionForm>
  );
}

function FieldEvidenceFields({ labels, documents }: { labels: PastureLabels; documents: FieldEvidenceDocumentCandidate[] }) {
  return (
    <fieldset className="rounded-2xl border border-border bg-background p-4 sm:col-span-2">
      <legend className="px-1 text-sm font-bold text-foreground">{labels.evidenceTitle}</legend>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">{labels.evidenceText}</p>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <label className="block rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-4">
          <span className="block text-xs font-bold uppercase tracking-[0.12em] text-primary">{labels.evidenceFiles}</span>
          <input name="evidenceFiles" type="file" multiple accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,image/jpeg,image/png,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="mt-3 block w-full text-sm text-foreground file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-3 file:py-2 file:text-xs file:font-bold file:text-primary-foreground" />
          <span className="mt-2 block text-xs leading-5 text-muted-foreground">{labels.evidenceFilesHelp}</span>
        </label>
        <div className="rounded-2xl border border-border p-4">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-primary">{labels.evidenceExisting}</p>
          {documents.length > 0 ? <div className="mt-3 max-h-40 space-y-2 overflow-y-auto pr-1">{documents.map((document) => <label key={document.id} className="flex min-w-0 items-start gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground"><input type="checkbox" name="evidenceDocumentId" value={document.id} className="h-4 w-4 shrink-0 accent-primary" /><span className="min-w-0"><span className="block truncate font-semibold">{document.title}</span><span className="block truncate text-xs text-muted-foreground">{document.filename}</span></span></label>)}</div> : <p className="mt-3 text-xs leading-5 text-muted-foreground">{labels.evidenceExistingEmpty}</p>}
        </div>
      </div>
    </fieldset>
  );
}

function MowingQuickFields({ labels }: { labels: PastureLabels }) {
  return <div className="grid gap-4 rounded-2xl border border-border bg-background p-4 sm:col-span-2 sm:grid-cols-2"><PastureField label={labels.mowingArea}><input name="areaHectares" inputMode="decimal" className={pastureFieldClass} /></PastureField><PastureField label={labels.cutNumber}><input name="cutNumber" inputMode="numeric" className={pastureFieldClass} /></PastureField><PastureField label={labels.estimatedYield}><input name="estimatedYieldKg" inputMode="decimal" className={pastureFieldClass} /></PastureField><PastureField label={labels.actualYield}><input name="actualYieldKg" inputMode="decimal" className={pastureFieldClass} /></PastureField><PastureField label={labels.destination}><input name="destination" className={pastureFieldClass} /></PastureField><label className="gandeo-checkbox-field flex items-center gap-2 text-sm text-foreground"><input type="checkbox" name="isPartial" className="h-4 w-4 accent-primary" />{labels.partialMowing}</label></div>;
}

function IncidentFields({ labels }: { labels: PastureLabels }) {
  return <div className="grid gap-4 rounded-2xl border border-danger/30 bg-danger-muted/30 p-4 sm:col-span-2 sm:grid-cols-2"><PastureField label={labels.incidentCategory}><SearchableSelect required name="incidentCategory" className={pastureFieldClass}>{CUADERNO_INCIDENT_CATEGORIES.map((category) => <option key={category} value={category}>{incidentCategoryLabel(category, labels)}</option>)}</SearchableSelect></PastureField><PastureField label={labels.priority}><SearchableSelect name="priority" defaultValue="medium" className={pastureFieldClass}><option value="low">{labels.priorityLow}</option><option value="medium">{labels.priorityMedium}</option><option value="high">{labels.priorityHigh}</option><option value="urgent">{labels.priorityUrgent}</option></SearchableSelect></PastureField><PastureField label={labels.dueDate}><input type="date" name="dueDate" className={pastureFieldClass} /></PastureField><label className="flex items-start gap-3 rounded-2xl border border-border bg-background p-3 text-sm text-foreground"><input type="checkbox" name="createTask" className="h-4 w-4 accent-primary" /><span><span className="block font-bold">{labels.createTask}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{labels.createTaskHelp}</span></span></label></div>;
}

function activityTypeLabel(type: CuadernoActivityType, labels: PastureLabels) {
  return ({ grazing: labels.activityGrazing, sector_change: labels.activitySectorChange, mowing: labels.activityMowing, inspection: labels.activityInspection, note: labels.activityNote, incident: labels.activityIncident })[type];
}

function activityTypeHelp(type: CuadernoActivityType, labels: PastureLabels) {
  return ({ grazing: labels.activityGrazingHelp, sector_change: labels.activitySectorChangeHelp, mowing: labels.activityMowingHelp, inspection: labels.activityInspectionHelp, note: labels.activityNoteHelp, incident: labels.activityIncidentHelp })[type];
}

function incidentCategoryLabel(category: (typeof CUADERNO_INCIDENT_CATEGORIES)[number], labels: PastureLabels) {
  return ({ broken_fence: labels.incidentBrokenFence, no_water: labels.incidentNoWater, animal_out: labels.incidentAnimalOut, poor_ground: labels.incidentPoorGround, other: labels.incidentOther })[category];
}
