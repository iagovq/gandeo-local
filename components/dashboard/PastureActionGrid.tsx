'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { CalendarClock, ClipboardPenLine, Fence, Layers3, Plus, RefreshCw, X } from 'lucide-react';

import {
  assignPastureLotAction,
  createGrazingOccupationAction,
  createMowingActivityAction,
  createOperationalUnitAction,
  createPastureAction,
  createPastureSectorAction,
} from '@/app/dashboard/actions';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { getTodayInputValue } from '@/lib/i18n/date';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';
import type { Lot } from '@/lib/domain/lots/lot.types';
import type { OperationalUnit, PastureSector } from '@/lib/domain/operations/operations.types';
import type { Pasture } from '@/lib/domain/pastures/pasture.types';
import type { PastureCoordinates } from '@/lib/domain/pastures/pasture-coordinates';
import { sumPastureAreas } from '@/lib/domain/operations/operations.rules';
import type { FieldEvidenceDocumentCandidate } from '@/lib/domain/evidence/evidence.service';
import { PastureField, PastureOperationalFields, pastureFieldClass, pastureTextareaClass, type PastureLabels } from '@/components/dashboard/PastureFormFields';
import { CuadernoActivityForm } from '@/components/dashboard/CuadernoActivityLauncher';

type ActionId = 'add' | 'unit' | 'rotation' | 'sector' | 'occupation' | 'mowing' | 'activity';
type PastureActionLabels = Messages['dashboard']['pastures'];

type PastureActionGridProps = {
  locale: Locale;
  farmId: string;
  labels: PastureActionLabels;
  pastures: Pasture[];
  lots: Lot[];
  operationalUnits: OperationalUnit[];
  sectors: PastureSector[];
  featuredCoordinates: PastureCoordinates | null;
  evidenceDocuments: FieldEvidenceDocumentCandidate[];
};

type ActionDefinition = {
  id: ActionId;
  title: string;
  text: string;
  icon: LucideIcon;
};

export function PastureActionGrid({
  locale,
  farmId,
  labels,
  pastures,
  lots,
  operationalUnits,
  sectors,
  featuredCoordinates,
  evidenceDocuments,
}: PastureActionGridProps) {
  const [openAction, setOpenAction] = useState<ActionId | null>(null);
  const [selectedPastureId, setSelectedPastureId] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [selectedPastureAreaHectares, setSelectedPastureAreaHectares] = useState<string | null>(null);
  const primaryActions: ActionDefinition[] = [
    { id: 'add', title: labels.addTitle, text: labels.addText, icon: Plus },
    { id: 'unit', title: labels.unitTitle, text: labels.unitText, icon: Fence },
    { id: 'rotation', title: labels.rotationTitle, text: labels.rotationText, icon: RefreshCw },
  ];
  const advancedActions: ActionDefinition[] = [
    { id: 'activity', title: labels.activityTitle, text: labels.activityText, icon: ClipboardPenLine },
    { id: 'sector', title: labels.sectorTitle, text: labels.sectorText, icon: Layers3 },
    { id: 'occupation', title: labels.occupationTitle, text: labels.occupationText, icon: CalendarClock },
    { id: 'mowing', title: labels.mowingTitle, text: labels.mowingText, icon: Fence },
  ];
  useEffect(() => {
    const onShortcut = (event: Event) => {
      const detail = (event as CustomEvent<{ action?: ActionId; pastureId?: string; zoneId?: string | null; areaHectares?: string | null }>).detail;
      const action = detail?.action;
      if (action && ['add', 'unit', 'rotation', 'sector', 'occupation', 'mowing', 'activity'].includes(action)) {
        setSelectedPastureId(detail.pastureId ?? null);
        setSelectedZoneId(detail.zoneId ?? null);
        setSelectedPastureAreaHectares(detail.areaHectares ?? null);
        setOpenAction(action);
      }
    };
    window.addEventListener('gandeo:pasture-action', onShortcut);
    return () => window.removeEventListener('gandeo:pasture-action', onShortcut);
  }, []);
  const activeDefinition = [...primaryActions, ...advancedActions].find((action) => action.id === openAction);

  return (
    <>
      <section id="parcel-actions" data-pasture-actions className="mb-8 flex justify-center" aria-labelledby="pasture-actions-title">
        <h2 id="pasture-actions-title" className="sr-only">{labels.actionsTitle}</h2>
        <div data-pasture-primary-actions className="grid w-full max-w-5xl min-w-0 gap-4 sm:grid-cols-3">
          {primaryActions.map((action) => <ActionButton key={action.id} action={action} onClick={() => setOpenAction(action.id)} />)}
        </div>
      </section>

      {openAction && activeDefinition ? (
        <ActionModal action={activeDefinition} onClose={() => { setOpenAction(null); setSelectedPastureId(null); setSelectedZoneId(null); setSelectedPastureAreaHectares(null); }} labels={labels}>
          {openAction === 'add' ? <AddPastureForm locale={locale} farmId={farmId} labels={labels} /> : null}
          {openAction === 'unit' ? <OperationalUnitForm locale={locale} farmId={farmId} labels={labels} pastures={pastures} featuredCoordinates={featuredCoordinates} /> : null}
          {openAction === 'rotation' ? <RotationForm locale={locale} farmId={farmId} labels={labels} pastures={pastures} lots={lots} /> : null}
          {openAction === 'sector' ? <SectorForm locale={locale} farmId={farmId} labels={labels} operationalUnits={operationalUnits} /> : null}
          {openAction === 'occupation' ? <OccupationForm locale={locale} farmId={farmId} labels={labels} operationalUnits={operationalUnits} sectors={sectors} lots={lots} pastures={pastures} pastureId={selectedPastureId} sectorId={selectedZoneId && sectors.some((sector) => sector.id === selectedZoneId) ? selectedZoneId : null} /> : null}
          {openAction === 'mowing' ? <MowingForm locale={locale} farmId={farmId} labels={labels} operationalUnits={operationalUnits} sectors={sectors} pastureId={selectedPastureId} sectorId={selectedZoneId && sectors.some((sector) => sector.id === selectedZoneId) ? selectedZoneId : null} areaHectares={selectedPastureAreaHectares} /> : null}
          {openAction === 'activity' ? <CuadernoActivityForm locale={locale} farmId={farmId} labels={labels} operationalUnits={operationalUnits} sectors={sectors} lots={lots} evidenceDocuments={evidenceDocuments} pastures={pastures} pastureId={selectedPastureId} /> : null}
        </ActionModal>
      ) : null}
    </>
  );
}

function ActionButton({ action, onClick }: { action: ActionDefinition; onClick: () => void }) {
  const Icon = action.icon;
  return (
    <button
      type="button"
      data-pasture-action={action.id}
      onClick={onClick}
      aria-label={action.title}
      className="group/action-card flex min-h-32 min-w-0 w-full flex-col items-center justify-center gap-4 rounded-[1.5rem] border border-border bg-card p-5 text-center shadow-sm transition duration-200 hover:-translate-y-1 hover:border-primary/50 hover:bg-primary/5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary sm:min-h-36 sm:p-6"
    >
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/10 transition duration-200 group-hover/action-card:scale-105 group-hover/action-card:bg-primary group-hover/action-card:text-primary-foreground">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <span className="block text-base font-bold text-foreground sm:text-lg">{action.title}</span>
    </button>
  );
}

function ActionModal({ action, onClose, labels, children }: { action: ActionDefinition; onClose: () => void; labels: PastureLabels; children: ReactNode }) {
  const Icon = action.icon;
  return (
    <ModalDialog labelledBy={`pasture-action-${action.id}-title`} onClose={onClose} panelClassName="max-w-3xl">
      <header className="flex items-start justify-between gap-4 border-b border-border p-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><Icon className="h-5 w-5" aria-hidden="true" /></span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{labels.eyebrow}</p>
            <h3 id={`pasture-action-${action.id}-title`} className="mt-1 text-xl font-bold text-foreground sm:text-2xl">{action.title}</h3>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{action.text}</p>
          </div>
        </div>
        <button type="button" onClick={onClose} className="gandeo-touch-target flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted/50 text-muted-foreground transition hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-primary" aria-label={labels.close}>
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>
      {children}
    </ModalDialog>
  );
}

function FormActions({ labels, onCancel }: { labels: PastureLabels; onCancel?: () => void }) {
  return (
    <div className="flex flex-wrap gap-2 border-t border-border pt-4 sm:col-span-2">
      <button type="submit" className="h-11 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground transition hover:bg-primary/90">{labels.save}</button>
      {onCancel ? <button type="button" onClick={onCancel} className="h-11 rounded-full border border-border bg-background px-6 text-sm font-semibold text-foreground transition hover:bg-muted">{labels.cancel}</button> : null}
    </div>
  );
}

function AddPastureForm({ locale, farmId, labels }: { locale: Locale; farmId: string; labels: PastureLabels }) {
  return (
    <form action={createPastureAction} className="grid max-h-[min(76dvh,48rem)] gap-4 overflow-y-auto p-5 sm:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="farmId" value={farmId} />
      <input type="hidden" name="source" value="manual" />
      <PastureField label={labels.name}><input required name="name" className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.area}><input name="areaHectares" inputMode="decimal" className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.latitude}><input name="centroidLat" inputMode="decimal" className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.longitude}><input name="centroidLng" inputMode="decimal" className={pastureFieldClass} /></PastureField>
      <PastureOperationalFields labels={labels} />
      <FormActions labels={labels} />
    </form>
  );
}

function OperationalUnitForm({ locale, farmId, labels, pastures, featuredCoordinates }: { locale: Locale; farmId: string; labels: PastureLabels; pastures: Pasture[]; featuredCoordinates: PastureCoordinates | null }) {
  const [selectedPastureIds, setSelectedPastureIds] = useState<string[]>([]);
  const [areaHectares, setAreaHectares] = useState('');
  const [areaManuallyEdited, setAreaManuallyEdited] = useState(false);

  function handlePastureToggle(pastureId: string, checked: boolean) {
    const nextSelectedPastureIds = checked
      ? [...selectedPastureIds, pastureId]
      : selectedPastureIds.filter((selectedPastureId) => selectedPastureId !== pastureId);
    setSelectedPastureIds(nextSelectedPastureIds);

    if (!areaManuallyEdited) {
      setAreaHectares(sumPastureAreas(pastures.filter((pasture) => nextSelectedPastureIds.includes(pasture.id))) ?? '');
    }
  }

  return (
    <form id="operational-unit-form" action={createOperationalUnitAction} className="grid max-h-[min(76dvh,48rem)] gap-4 overflow-y-auto p-5 sm:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="farmId" value={farmId} />
      <PastureField label={labels.unitName}><input required name="name" className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.area}>
        <input
          name="areaHectares"
          inputMode="decimal"
          value={areaHectares}
          onChange={(event) => {
            setAreaManuallyEdited(true);
            setAreaHectares(event.target.value);
          }}
          aria-describedby="operational-unit-area-hint"
          className={pastureFieldClass}
        />
        <span id="operational-unit-area-hint" className="mt-2 block text-xs leading-5 text-muted-foreground">{labels.unitAreaHint}</span>
      </PastureField>
      <div data-weather-location-fields className="rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:col-span-2">
        <p className="text-sm font-bold text-foreground">{labels.unitCoordinatesTitle}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{labels.unitCoordinatesText}</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <PastureField label={labels.latitude}><input name="centroidLat" inputMode="decimal" defaultValue={featuredCoordinates?.lat ?? ''} className={pastureFieldClass} /></PastureField>
          <PastureField label={labels.longitude}><input name="centroidLng" inputMode="decimal" defaultValue={featuredCoordinates?.lng ?? ''} className={pastureFieldClass} /></PastureField>
        </div>
      </div>
      <PastureField label={labels.notes} wide><textarea name="description" rows={2} className={pastureTextareaClass} /></PastureField>
      {pastures.length > 0 ? (
        <fieldset className="rounded-2xl border border-border bg-background p-4 sm:col-span-2">
          <legend className="px-1 text-sm font-bold text-foreground">{labels.parcel}</legend>
          <p className="mb-3 text-xs leading-5 text-muted-foreground">{labels.unitParcelHelp}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {pastures.map((pasture) => <label key={pasture.id} className="flex min-w-0 items-start gap-2 rounded-xl border border-border px-3 py-2 text-sm text-foreground"><input type="checkbox" name="pastureIds" value={pasture.id} checked={selectedPastureIds.includes(pasture.id)} onChange={(event) => handlePastureToggle(pasture.id, event.target.checked)} className="h-4 w-4 shrink-0 accent-primary" /><span className="min-w-0"><span className="block truncate font-semibold">{pasture.name}</span><span className="block truncate text-xs text-muted-foreground">{pasture.cadastralReference ?? labels.noCadastreReference}</span></span></label>)}
          </div>
        </fieldset>
      ) : null}
      <label className="flex items-start gap-3 rounded-2xl border border-border bg-background p-4 text-sm sm:col-span-2"><input required type="checkbox" name="contiguousConfirmed" className="h-4 w-4 accent-primary" /><span>{labels.contiguityConfirm}</span></label>
      <div className="border-t border-border pt-4 sm:col-span-2"><button type="submit" className="h-11 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground">{labels.createUnit}</button></div>
    </form>
  );
}

function RotationForm({ locale, farmId, labels, pastures, lots }: { locale: Locale; farmId: string; labels: PastureLabels; pastures: Pasture[]; lots: Lot[] }) {
  return (
    <form action={assignPastureLotAction} className="grid max-h-[min(76dvh,48rem)] gap-4 overflow-y-auto p-5 sm:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="farmId" value={farmId} />
      <PastureField label={labels.pasture}><SearchableSelect required name="pastureId" className={pastureFieldClass}><option value="">{labels.choosePasture}</option>{pastures.map((pasture) => <option key={pasture.id} value={pasture.id}>{pasture.name}</option>)}</SearchableSelect></PastureField>
      <PastureField label={labels.lot}><SearchableSelect required name="lotId" className={pastureFieldClass}><option value="">{labels.chooseLot}</option>{lots.map((lot) => <option key={lot.id} value={lot.id}>{lot.name}</option>)}</SearchableSelect></PastureField>
      <PastureField label={labels.startDate} wide><input required type="date" name="startDate" defaultValue={getTodayInputValue()} className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.notes} wide><textarea name="notes" rows={3} className={pastureTextareaClass} /></PastureField>
      <FormActions labels={labels} />
    </form>
  );
}

function SectorForm({ locale, farmId, labels, operationalUnits }: { locale: Locale; farmId: string; labels: PastureLabels; operationalUnits: OperationalUnit[] }) {
  return (
    <form action={createPastureSectorAction} className="grid max-h-[min(76dvh,48rem)] gap-4 overflow-y-auto p-5 sm:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="farmId" value={farmId} />
      <PastureField label={labels.unitName}><SearchableSelect required name="operationalUnitId" className={pastureFieldClass}>{operationalUnits.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</SearchableSelect></PastureField>
      <PastureField label={labels.name}><input required name="name" placeholder={labels.sectorNamePlaceholder} className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.area}><input required name="areaHectares" inputMode="decimal" placeholder={labels.hectareSuggestion} className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.sectorKind}><SearchableSelect name="sectorKind" className={pastureFieldClass}><option value="temporary">{labels.temporarySector}</option><option value="permanent">{labels.permanentSector}</option></SearchableSelect></PastureField>
      <PastureField label={labels.notes} wide><textarea name="notes" rows={2} className={pastureTextareaClass} /></PastureField>
      <div className="border-t border-border pt-4 sm:col-span-2"><button type="submit" className="h-11 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground">{labels.createSector}</button></div>
    </form>
  );
}

function OccupationForm({ locale, farmId, labels, operationalUnits, sectors, lots, pastures, pastureId, sectorId }: { locale: Locale; farmId: string; labels: PastureLabels; operationalUnits: OperationalUnit[]; sectors: PastureSector[]; lots: Lot[]; pastures: Pasture[]; pastureId: string | null; sectorId: string | null }) {
  return (
    <form action={createGrazingOccupationAction} className="grid max-h-[min(76dvh,48rem)] gap-4 overflow-y-auto p-5 sm:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="farmId" value={farmId} />
      <PastureField label={labels.unitName}><SearchableSelect required name="operationalUnitId" className={pastureFieldClass}>{operationalUnits.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</SearchableSelect></PastureField>
      <PastureField label={labels.parcel}><SearchableSelect name="pastureId" defaultValue={pastureId ?? ''} className={pastureFieldClass}><option value="">{labels.noPasture}</option>{pastures.map((pasture) => <option key={pasture.id} value={pasture.id}>{pasture.name}</option>)}</SearchableSelect></PastureField>
      <PastureField label={labels.sector}><SearchableSelect name="sectorId" defaultValue={sectorId ?? ''} className={pastureFieldClass}><option value="">{labels.noSector}</option>{sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}</SearchableSelect></PastureField>
      <PastureField label={labels.lot}><SearchableSelect name="lotId" className={pastureFieldClass}><option value="">{labels.chooseLot}</option>{lots.map((lot) => <option key={lot.id} value={lot.id}>{lot.name}</option>)}</SearchableSelect></PastureField>
      <PastureField label={labels.startDate}><input required type="date" name="startedAt" defaultValue={getTodayInputValue()} className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.endDate}><input type="date" name="endedAt" className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.notes} wide><textarea name="notes" rows={2} className={pastureTextareaClass} /></PastureField>
      <div className="border-t border-border pt-4 sm:col-span-2"><button type="submit" className="h-11 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground">{labels.saveOccupation}</button></div>
    </form>
  );
}

function MowingForm({ locale, farmId, labels, operationalUnits, sectors, pastureId, sectorId, areaHectares }: { locale: Locale; farmId: string; labels: PastureLabels; operationalUnits: OperationalUnit[]; sectors: PastureSector[]; pastureId: string | null; sectorId: string | null; areaHectares: string | null }) {
  return (
    <form action={createMowingActivityAction} className="grid max-h-[min(76dvh,48rem)] gap-4 overflow-y-auto p-5 sm:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="farmId" value={farmId} />
      <input type="hidden" name="pastureId" value={pastureId ?? ''} />
      <PastureField label={labels.unitName}><SearchableSelect required name="operationalUnitId" className={pastureFieldClass}>{operationalUnits.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</SearchableSelect></PastureField>
      <PastureField label={labels.sector}><SearchableSelect name="sectorId" defaultValue={sectorId ?? ''} className={pastureFieldClass}><option value="">{labels.noSector}</option>{sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}</SearchableSelect></PastureField>
      <PastureField label={labels.cutNumber}><input name="cutNumber" inputMode="numeric" className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.mowingArea}><input name="areaHectares" inputMode="decimal" defaultValue={areaHectares ?? ''} className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.plannedDate}><input type="date" name="plannedDate" defaultValue={getTodayInputValue()} className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.cutDate}><input type="date" name="cutDate" defaultValue={getTodayInputValue()} className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.estimatedYield}><input name="estimatedYieldKg" inputMode="decimal" className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.actualYield}><input name="actualYieldKg" inputMode="decimal" className={pastureFieldClass} /></PastureField>
      <PastureField label={labels.destination}><input name="destination" className={pastureFieldClass} /></PastureField>
      <label className="gandeo-checkbox-field flex items-center gap-2 text-sm text-foreground"><input type="checkbox" name="isPartial" className="h-4 w-4 accent-primary" />{labels.partialMowing}</label>
      <PastureField label={labels.notes} wide><textarea name="qualityNotes" rows={2} className={pastureTextareaClass} /></PastureField>
      <div className="border-t border-border pt-4 sm:col-span-2"><button type="submit" className="h-11 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground">{labels.saveMowing}</button></div>
    </form>
  );
}
