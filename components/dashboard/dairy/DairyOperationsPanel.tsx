'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Container,
  Droplets,
  FlaskConical,
  Settings2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';

import {
  archiveDairyTankAction,
  completeMilkExclusionAction,
  createDairyLactationAction,
  createDairyTankAction,
  createManualMilkExclusionAction,
  createMilkProductionAction,
  createMilkSampleAction,
  transitionDairyLactationAction,
  transitionDairyRecordAction,
} from '@/app/dashboard/dairy.actions';
import {
  DairyActionModal,
  DairyStatusBadge,
  formatInhibitorStatus,
  formatMilkScope,
  formatSampleContext,
} from '@/components/dashboard/dairy/DairyActionModal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { Animal } from '@/lib/domain/animals/animal.types';
import { summarizeDairyHerdIntelligence } from '@/lib/domain/dairy-core/dairy-core.rules';
import type { DairyOperationsSnapshot } from '@/lib/domain/dairy-core/dairy-core.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type Labels = Messages['dashboard']['dairy'];
type OperationModal =
  | 'production'
  | 'sample'
  | 'lactation'
  | 'tank'
  | 'manageTanks'
  | 'withdrawal'
  | 'manageLactations'
  | 'finishWithdrawals'
  | null;

const field = 'min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25';

function Hidden({ farmId, locale }: { farmId: string; locale: Locale }) {
  return <><input type="hidden" name="farmId" value={farmId} /><input type="hidden" name="locale" value={locale} /></>;
}

function AnimalSelect({ animals, name = 'animalId', required = true, className = field }: { animals: Animal[]; name?: string; required?: boolean; className?: string }) {
  return (
    <SearchableSelect className={className} name={name} required={required} aria-label="Animal">
      <option value="">—</option>
      {animals.filter((animal) => animal.sex === 'female' && animal.status === 'active').map((animal) => (
        <option value={animal.id} key={animal.id}>{animal.earTag}{animal.name ? ` · ${animal.name}` : ''}</option>
      ))}
    </SearchableSelect>
  );
}

function Submit({ children }: { children: string }) {
  return <button className="min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground outline-none transition hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2" type="submit">{children}</button>;
}

function formatNum(value: number, locale: Locale, digits = 1) {
  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    maximumFractionDigits: digits,
  }).format(value);
}

export function DairyOperationsPanel({
  farmId,
  locale,
  snapshot,
  animals,
  labels,
}: {
  farmId: string;
  locale: Locale;
  snapshot: DairyOperationsSnapshot;
  animals: Animal[];
  labels: Labels;
}) {
  const gl = locale === 'gl';
  const [activeModal, setActiveModal] = useState<OperationModal>(null);

  const activeLactations = snapshot.lactations.filter((item) => item.status === 'active');
  const openLactations = snapshot.lactations.filter((item) => item.status === 'active' || item.status === 'dry');
  const activeExclusions = snapshot.exclusions.filter((item) => item.status === 'active');
  const draftSamples = snapshot.samples.filter((item) => item.status === 'draft');
  const activeTanks = snapshot.tanks.filter((tank) => tank.status === 'active');
  const today = new Date().toISOString().slice(0, 10);
  const animalLabel = (animalId: string) => {
    const found = animals.find((animal) => animal.id === animalId);
    if (!found) return animalId;
    return found.name ? `${found.earTag} · ${found.name}` : found.earTag;
  };

  const intelligence = useMemo(
    () =>
      summarizeDairyHerdIntelligence({
        lactations: snapshot.lactations,
        samples: snapshot.samples,
        latestDailyLiters: snapshot.summary.production.liters,
        cowsInMilk: snapshot.summary.cowsInMilk,
      }),
    [snapshot.lactations, snapshot.samples, snapshot.summary.production.liters, snapshot.summary.cowsInMilk],
  );

  const fpBadge =
    intelligence.fatProteinBand === 'balanced'
      ? { label: gl ? 'Equilibrado (1,05–1,40)' : 'Equilibrado (1,05–1,40)', tone: 'success' as const }
      : intelligence.fatProteinBand === 'acidosis_watch'
        ? { label: gl ? 'Ratio baixo (< 1,05)' : 'Ratio bajo (< 1,05)', tone: 'warning' as const }
        : intelligence.fatProteinBand === 'ketosis_watch'
          ? { label: gl ? 'Ratio alto (> 1,40)' : 'Ratio alto (> 1,40)', tone: 'warning' as const }
          : null;

  return (
    <section className="min-w-0 rounded-[1.75rem] border border-border bg-card p-4 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-semibold text-primary">{labels.eyebrow}</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight">{labels.operations.title}</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{labels.operations.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveModal('production')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Droplets className="h-4 w-4" aria-hidden="true" />
            {labels.operations.newProduction}
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('sample')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <FlaskConical className="h-4 w-4 text-primary" aria-hidden="true" />
            {labels.operations.newSample}
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('lactation')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            {labels.operations.newLactation}
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('withdrawal')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-warning/40 bg-warning-muted px-4 py-2 text-sm font-semibold text-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ShieldAlert className="h-4 w-4 text-warning" aria-hidden="true" />
            {labels.operations.newWithdrawal}
          </button>
        </div>
      </div>

      {/* Secondary Management Triggers (Popups) */}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveModal('manageLactations')}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-muted/30 px-3.5 text-xs font-semibold text-foreground transition hover:bg-muted"
        >
          <CalendarClock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          {labels.operations.manageLactations} ({openLactations.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveModal('finishWithdrawals')}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-muted/30 px-3.5 text-xs font-semibold text-foreground transition hover:bg-muted"
        >
          <ShieldAlert className="h-4 w-4 text-warning" aria-hidden="true" />
          {labels.operations.finishWithdrawals} ({activeExclusions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveModal('tank')}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-muted/30 px-3.5 text-xs font-semibold text-foreground transition hover:bg-muted"
        >
          <Container className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          {labels.operations.newTank}
        </button>
        <button
          type="button"
          onClick={() => setActiveModal('manageTanks')}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-muted/30 px-3.5 text-xs font-semibold text-foreground transition hover:bg-muted"
        >
          <Settings2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          {labels.operations.manageTanks} ({activeTanks.length})
        </button>
      </div>

      {/* Competitor-grade Dairy Herd Intelligence (DIM/DEL, L/cow/day, F/P Ratio, SCC Attention) */}
      <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-border/70 bg-muted/35 p-4">
          <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {gl ? 'DEL medio (Días en Leite)' : 'DEL medio (Días en Leche)'}
          </dt>
          <dd className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            {intelligence.averageDaysInMilk === null ? '—' : `${intelligence.averageDaysInMilk} d`}
          </dd>
          <p className="mt-1 text-xs text-muted-foreground">
            {intelligence.freshCowsCount} {gl ? 'recién paridas' : 'recién paridas'} · {intelligence.dryCowsCount} {gl ? 'secas' : 'secas'}
          </p>
        </div>

        <div className="rounded-2xl border border-border/70 bg-muted/35 p-4">
          <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {gl ? 'Media por vaca en muxidura' : 'Media por vaca en ordeño'}
          </dt>
          <dd className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            {intelligence.litersPerCowPerDay === null ? '—' : `${formatNum(intelligence.litersPerCowPerDay, locale, 1)} L/d`}
          </dd>
          <p className="mt-1 text-xs text-muted-foreground">
            {snapshot.summary.cowsInMilk} {gl ? 'vacas en lactación activa' : 'vacas en lactación activa'}
          </p>
        </div>

        <div className="rounded-2xl border border-border/70 bg-muted/35 p-4">
          <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {gl ? 'Ratio Graxa / Proteína' : 'Ratio Grasa / Proteína'}
          </dt>
          <dd className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            {intelligence.fatToProteinRatio === null ? '—' : formatNum(intelligence.fatToProteinRatio, locale, 2)}
          </dd>
          <div className="mt-1.5">
            {fpBadge ? <DairyStatusBadge tone={fpBadge.tone}>{fpBadge.label}</DairyStatusBadge> : <span className="text-xs text-muted-foreground">—</span>}
          </div>
        </div>

        <div className="rounded-2xl border border-border/70 bg-muted/35 p-4">
          <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {gl ? 'Último RCS e tendencia' : 'Último RCS y tendencia'}
          </dt>
          <dd className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
            {intelligence.latestScc === null ? '—' : formatNum(intelligence.latestScc, locale, 0)}
          </dd>
          <p className="mt-1 text-xs text-muted-foreground">
            {intelligence.sccDeltaPct === null
              ? gl ? 'cél/ml · sen mostra previa' : 'cél/ml · sin muestra previa'
              : `${intelligence.sccDeltaPct > 0 ? '+' : ''}${formatNum(intelligence.sccDeltaPct, locale, 1)}% ${gl ? 'vs mostra anterior' : 'vs muestra anterior'}`}
          </p>
        </div>
      </dl>

      {/* Attention Lists: Extended Lactations (≥305 DIM) & High SCC Cows (≥200k) */}
      {(intelligence.extendedLactationCows.length > 0 || intelligence.highSccAnimals.length > 0) ? (
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {intelligence.extendedLactationCows.length > 0 ? (
            <div className="rounded-2xl border border-warning/30 bg-warning-muted/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <CalendarClock className="h-4 w-4 text-warning" aria-hidden="true" />
                  {gl ? 'Lactacións longas (≥ 305 DEL · revisar secado)' : 'Lactaciones largas (≥ 305 DEL · revisar secado)'}
                </p>
                <DairyStatusBadge tone="warning">{intelligence.extendedLactationCows.length}</DairyStatusBadge>
              </div>
              <ul className="mt-2.5 grid gap-1.5 text-xs">
                {intelligence.extendedLactationCows.slice(0, 5).map((item) => (
                  <li key={item.lactationId} className="flex items-center justify-between gap-2 rounded-lg bg-background/80 px-3 py-1.5">
                    <span className="truncate font-semibold text-foreground">{animalLabel(item.animalId)} · #{item.lactationNumber}</span>
                    <span className="shrink-0 font-bold tabular-nums text-warning">{item.daysInMilk} DEL</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {intelligence.highSccAnimals.length > 0 ? (
            <div className="rounded-2xl border border-danger/30 bg-danger-muted/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <AlertTriangle className="h-4 w-4 text-danger" aria-hidden="true" />
                  {gl ? 'Vacas con RCS elevado (≥ 200.000 cél/ml)' : 'Vacas con RCS elevado (≥ 200.000 cél/ml)'}
                </p>
                <DairyStatusBadge tone="danger">{intelligence.highSccAnimals.length}</DairyStatusBadge>
              </div>
              <ul className="mt-2.5 grid gap-1.5 text-xs">
                {intelligence.highSccAnimals.slice(0, 5).map((item) => (
                  <li key={item.animalId} className="flex items-center justify-between gap-2 rounded-lg bg-background/80 px-3 py-1.5">
                    <span className="truncate font-semibold text-foreground">{animalLabel(item.animalId)}</span>
                    <span className="shrink-0 font-bold tabular-nums text-danger">
                      {formatNum(item.somaticCellsPerMl, locale, 0)} cél/ml
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      <p className="mt-5 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
        {labels.common.requiredReview}
      </p>

      {/* Recent Production Table */}
      <div className="mt-6">
        <h3 className="mb-3 text-lg font-semibold">{labels.operations.recentProduction}</h3>
        <div className="overflow-x-auto rounded-2xl border border-border">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">{labels.operations.recentProduction}</caption>
            <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{labels.common.date}</th>
                <th className="px-4 py-3">{labels.operations.scope}</th>
                <th className="px-4 py-3">{labels.operations.liters}</th>
                <th className="px-4 py-3">{labels.common.status}</th>
                <th className="px-4 py-3">{labels.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.production.slice(0, 12).map((record) => (
                <tr className="border-t border-border align-middle" key={record.id}>
                  <td className="px-4 py-3 tabular-nums">{record.recordDate}</td>
                  <td className="px-4 py-3">{formatMilkScope(record.scope, locale)}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{formatNum(record.liters, locale, 1)} L</td>
                  <td className="px-4 py-3">
                    <DairyStatusBadge
                      tone={record.status === 'confirmed' ? 'success' : record.status === 'draft' ? 'warning' : 'neutral'}
                    >
                      {record.status === 'confirmed' ? labels.common.confirmed : record.status === 'draft' ? labels.common.draft : labels.common.cancelled}
                    </DairyStatusBadge>
                  </td>
                  <td className="px-4 py-3">
                    {record.status === 'draft' ? (
                      <form action={transitionDairyRecordAction}>
                        <Hidden farmId={farmId} locale={locale} />
                        <input name="recordType" type="hidden" value="production" />
                        <input name="recordId" type="hidden" value={record.id} />
                        <input name="targetStatus" type="hidden" value="confirmed" />
                        <button className="min-h-10 rounded-xl border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary outline-none transition hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-primary" type="submit">
                          {labels.common.confirm}
                        </button>
                      </form>
                    ) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {snapshot.production.length === 0 ? <p className="p-4 text-sm text-muted-foreground">{labels.common.empty}</p> : null}
        </div>
      </div>

      {/* Recent Quality Samples Table */}
      <div className="mt-6">
        <h3 className="mb-3 text-lg font-semibold">{labels.operations.recentSamples}</h3>
        <div className="overflow-x-auto rounded-2xl border border-border">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <caption className="sr-only">{labels.operations.recentSamples}</caption>
            <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{labels.common.date}</th>
                <th className="px-4 py-3">{labels.operations.context}</th>
                <th className="px-4 py-3">{labels.overview.fat} / {labels.overview.protein}</th>
                <th className="px-4 py-3">{labels.overview.somaticCells}</th>
                <th className="px-4 py-3">{labels.operations.inhibitors}</th>
                <th className="px-4 py-3">{labels.common.status}</th>
                <th className="px-4 py-3">{labels.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.samples.slice(0, 12).map((sample) => {
                const inh = formatInhibitorStatus(sample.inhibitorsStatus, locale);
                return (
                  <tr className="border-t border-border align-middle" key={sample.id}>
                    <td className="px-4 py-3 tabular-nums">{sample.sampledAt.slice(0, 16).replace('T', ' ')}</td>
                    <td className="px-4 py-3">{formatSampleContext(sample.context, locale)}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {sample.fatPercent != null ? `${formatNum(sample.fatPercent, locale, 2)}%` : '—'} /{' '}
                      {sample.proteinPercent != null ? `${formatNum(sample.proteinPercent, locale, 2)}%` : '—'}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {sample.somaticCellsPerMl != null ? formatNum(sample.somaticCellsPerMl, locale, 0) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <DairyStatusBadge tone={inh.tone}>{inh.label}</DairyStatusBadge>
                    </td>
                    <td className="px-4 py-3">
                      <DairyStatusBadge
                        tone={sample.status === 'confirmed' ? 'success' : sample.status === 'draft' ? 'warning' : 'neutral'}
                      >
                        {sample.status === 'confirmed' ? labels.common.confirmed : sample.status === 'draft' ? labels.common.draft : labels.common.cancelled}
                      </DairyStatusBadge>
                    </td>
                    <td className="px-4 py-3">
                      {sample.status === 'draft' ? (
                        <form action={transitionDairyRecordAction}>
                          <Hidden farmId={farmId} locale={locale} />
                          <input name="recordType" type="hidden" value="sample" />
                          <input name="recordId" type="hidden" value={sample.id} />
                          <input name="targetStatus" type="hidden" value="confirmed" />
                          <button className="min-h-10 rounded-xl border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary outline-none transition hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-primary" type="submit">
                            {labels.common.confirm}
                          </button>
                        </form>
                      ) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {snapshot.samples.length === 0 ? <p className="p-4 text-sm text-muted-foreground">{labels.common.empty}</p> : null}
        </div>
      </div>

      {draftSamples.length > 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">{labels.operations.pendingSamples}: {draftSamples.length}</p>
      ) : null}

      {/* Modal 1: Registrar producción */}
      <DairyActionModal open={activeModal === 'production'} title={labels.operations.newProduction} onClose={() => setActiveModal(null)}>
        <form action={createMilkProductionAction} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Hidden farmId={farmId} locale={locale} />
          <label className="text-sm font-medium">{labels.common.date}<input className={`${field} mt-1`} name="recordDate" type="date" defaultValue={today} required /></label>
          <label className="text-sm font-medium">{labels.operations.liters}<input className={`${field} mt-1`} name="liters" type="number" min="0.01" step="0.01" inputMode="decimal" required /></label>
          <label className="text-sm font-medium">{labels.operations.scope}<SearchableSelect className={`${field} mt-1`} name="scope" defaultValue="farm"><option value="farm">Explotación</option><option value="tank">Tanque</option><option value="animal">Animal</option></SearchableSelect></label>
          <label className="text-sm font-medium">{labels.operations.shift}<SearchableSelect className={`${field} mt-1`} name="shift" defaultValue="daily"><option value="morning">{gl ? 'Mañá' : 'Mañana'}</option><option value="afternoon">Tarde</option><option value="night">{gl ? 'Noite' : 'Noche'}</option><option value="daily">{gl ? 'Día completo' : 'Día completo'}</option><option value="robotic">Robot</option></SearchableSelect></label>
          <label className="text-sm font-medium">{labels.operations.tank}<SearchableSelect className={`${field} mt-1`} name="tankId"><option value="">—</option>{activeTanks.map((tank) => <option key={tank.id} value={tank.id}>{tank.name}</option>)}</SearchableSelect></label>
          <label className="text-sm font-medium">{labels.operations.animal}<AnimalSelect animals={animals} required={false} className={`${field} mt-1`} /></label>
          <label className="text-sm font-medium sm:col-span-2">{labels.operations.lactations}<SearchableSelect className={`${field} mt-1`} name="lactationId"><option value="">—</option>{activeLactations.map((item) => <option key={item.id} value={item.id}>{animalLabel(item.animalId)} · #{item.lactationNumber}</option>)}</SearchableSelect></label>
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium sm:col-span-2"><input name="confirm" type="checkbox" />{labels.common.saveConfirmed}</label>
          <div className="flex justify-end sm:col-span-2"><Submit>{labels.common.add}</Submit></div>
        </form>
      </DairyActionModal>

      {/* Modal 2: Registrar muestra de calidad */}
      <DairyActionModal open={activeModal === 'sample'} title={labels.operations.newSample} onClose={() => setActiveModal(null)} maxWidthClass="max-w-3xl">
        <form action={createMilkSampleAction} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Hidden farmId={farmId} locale={locale} />
          <label className="text-sm font-medium sm:col-span-2">{labels.operations.sampledAt}<input className={`${field} mt-1`} name="sampledAt" type="datetime-local" required /></label>
          <label className="text-sm font-medium">{labels.operations.context}<SearchableSelect className={`${field} mt-1`} name="context" defaultValue="farm_control"><option value="farm_control">{gl ? 'Control en granxa' : 'Control en granja'}</option><option value="quality_payment">{gl ? 'Pago por calidade' : 'Pago por calidad'}</option><option value="milk_recording">{gl ? 'Control leiteiro' : 'Control lechero'}</option><option value="tank">Tanque</option><option value="animal">Animal</option></SearchableSelect></label>
          <label className="text-sm font-medium">{labels.operations.inhibitors}<SearchableSelect className={`${field} mt-1`} name="inhibitorsStatus" defaultValue="not_tested"><option value="not_tested">{gl ? 'Non analizado' : 'No analizado'}</option><option value="negative">Negativo</option><option value="positive">Positivo</option><option value="inconclusive">{gl ? 'Non concluínte' : 'No concluyente'}</option></SearchableSelect></label>
          <label className="text-sm font-medium">{labels.operations.tank}<SearchableSelect className={`${field} mt-1`} name="tankId"><option value="">—</option>{activeTanks.map((tank) => <option key={tank.id} value={tank.id}>{tank.name}</option>)}</SearchableSelect></label>
          <label className="text-sm font-medium">{labels.operations.animal}<AnimalSelect animals={animals} name="animalId" required={false} className={`${field} mt-1`} /></label>
          <label className="text-sm font-medium">{labels.operations.fat}<input className={`${field} mt-1`} name="fatPercent" type="number" min="0" step="0.01" /></label>
          <label className="text-sm font-medium">{labels.operations.protein}<input className={`${field} mt-1`} name="proteinPercent" type="number" min="0" step="0.01" /></label>
          <label className="text-sm font-medium">{labels.operations.lactose}<input className={`${field} mt-1`} name="lactosePercent" type="number" min="0" max="100" step="0.01" /></label>
          <label className="text-sm font-medium">{labels.operations.solidsNonFat}<input className={`${field} mt-1`} name="solidsNonFatPercent" type="number" min="0" max="100" step="0.01" /></label>
          <label className="text-sm font-medium">{labels.operations.casein}<input className={`${field} mt-1`} name="caseinPercent" type="number" min="0" max="100" step="0.01" /></label>
          <label className="text-sm font-medium">{labels.operations.urea}<input className={`${field} mt-1`} name="ureaMgDl" type="number" min="0" step="0.01" /></label>
          <label className="text-sm font-medium">{labels.operations.ph}<input className={`${field} mt-1`} name="ph" type="number" min="0" max="14" step="0.001" /></label>
          <label className="text-sm font-medium">{labels.operations.bhb}<input className={`${field} mt-1`} name="bhbMmolL" type="number" min="0" step="0.001" /></label>
          <label className="text-sm font-medium">{labels.operations.somaticCells}<input className={`${field} mt-1`} name="somaticCellsPerMl" type="number" min="0" step="1" /></label>
          <label className="text-sm font-medium">{labels.operations.bacteria}<input className={`${field} mt-1`} name="bacteriaCfuPerMl" type="number" min="0" step="1" /></label>
          <label className="text-sm font-medium">{labels.operations.freezingPoint}<input className={`${field} mt-1`} name="freezingPointC" type="number" step="0.00001" /></label>
          <label className="text-sm font-medium">{labels.operations.laboratory}<input className={`${field} mt-1`} name="laboratory" /></label>
          <label className="text-sm font-medium sm:col-span-2">{labels.operations.sampleCode}<input className={`${field} mt-1`} name="sampleCode" /></label>
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium sm:col-span-2"><input name="confirm" type="checkbox" />{labels.common.saveConfirmed}</label>
          <div className="flex justify-end sm:col-span-2"><Submit>{labels.common.add}</Submit></div>
        </form>
      </DairyActionModal>

      {/* Modal 3: Nueva lactación */}
      <DairyActionModal open={activeModal === 'lactation'} title={labels.operations.newLactation} onClose={() => setActiveModal(null)}>
        <form action={createDairyLactationAction} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Hidden farmId={farmId} locale={locale} />
          <label className="text-sm font-medium sm:col-span-2">{labels.operations.animal}<AnimalSelect animals={animals} className={`${field} mt-1`} /></label>
          <label className="text-sm font-medium">{labels.operations.lactationNumber}<input className={`${field} mt-1`} name="lactationNumber" type="number" min="1" step="1" required /></label>
          <label className="text-sm font-medium">{labels.operations.startDate}<input className={`${field} mt-1`} name="startDate" type="date" defaultValue={today} required /></label>
          <label className="text-sm font-medium sm:col-span-2">Notas<textarea className={`${field} mt-1 min-h-24`} name="notes" /></label>
          <div className="flex justify-end sm:col-span-2"><Submit>{labels.common.add}</Submit></div>
        </form>
      </DairyActionModal>

      {/* Modal 4: Nuevo tanque */}
      <DairyActionModal open={activeModal === 'tank'} title={labels.operations.newTank} onClose={() => setActiveModal(null)}>
        <form action={createDairyTankAction} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Hidden farmId={farmId} locale={locale} />
          <label className="text-sm font-medium">{labels.operations.name}<input className={`${field} mt-1`} name="name" required /></label>
          <label className="text-sm font-medium">{labels.operations.identifier}<input className={`${field} mt-1`} name="identifier" /></label>
          <label className="text-sm font-medium">{labels.operations.capacity}<input className={`${field} mt-1`} name="capacityLiters" type="number" min="1" step="0.01" required /></label>
          <label className="text-sm font-medium">{labels.operations.targetTemperature}<input className={`${field} mt-1`} name="targetTemperatureC" type="number" step="0.1" /></label>
          <div className="flex justify-end sm:col-span-2"><Submit>{labels.common.add}</Submit></div>
        </form>
      </DairyActionModal>

      {/* Modal 5: Gestionar tanques */}
      <DairyActionModal open={activeModal === 'manageTanks'} title={labels.operations.manageTanks} onClose={() => setActiveModal(null)}>
        {activeTanks.length > 0 ? (
          <ul className="grid min-w-0 gap-3">
            {activeTanks.map((tank) => (
              <li className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-background p-3 sm:flex-row sm:items-center sm:justify-between" key={tank.id}>
                <span className="min-w-0 truncate text-sm font-semibold">{tank.name} · {tank.capacityLiters} L</span>
                <form action={archiveDairyTankAction}>
                  <Hidden farmId={farmId} locale={locale} />
                  <input name="tankId" type="hidden" value={tank.id} />
                  <button className="min-h-11 rounded-xl border border-border px-3 py-2 text-sm font-semibold outline-none transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary" type="submit">
                    {labels.operations.archiveTank}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">{labels.common.empty}</p>}
      </DairyActionModal>

      {/* Modal 6: Registrar retirada manual */}
      <DairyActionModal open={activeModal === 'withdrawal'} title={labels.operations.newWithdrawal} onClose={() => setActiveModal(null)}>
        <form action={createManualMilkExclusionAction} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Hidden farmId={farmId} locale={locale} />
          <label className="text-sm font-medium sm:col-span-2">{labels.operations.animal}<AnimalSelect animals={animals} className={`${field} mt-1`} /></label>
          <label className="text-sm font-medium">{labels.operations.startsAt}<input className={`${field} mt-1`} name="startsAt" type="datetime-local" required /></label>
          <label className="text-sm font-medium">{labels.operations.expectedEndsAt}<input className={`${field} mt-1`} name="expectedEndsAt" type="datetime-local" /></label>
          <label className="text-sm font-medium sm:col-span-2">{labels.operations.destination}<SearchableSelect className={`${field} mt-1`} name="destination" defaultValue="separated"><option value="separated">Separada</option><option value="discarded">{gl ? 'Desbotada' : 'Desechada'}</option><option value="other">{gl ? 'Outro' : 'Otro'}</option></SearchableSelect></label>
          <label className="text-sm font-medium sm:col-span-2">{labels.operations.reason}<textarea className={`${field} mt-1 min-h-24`} name="reason" required /></label>
          <div className="flex justify-end sm:col-span-2"><Submit>{labels.common.add}</Submit></div>
        </form>
      </DairyActionModal>

      {/* Modal 7: Gestionar lactaciones */}
      <DairyActionModal open={activeModal === 'manageLactations'} title={labels.operations.manageLactations} onClose={() => setActiveModal(null)}>
        {openLactations.length > 0 ? (
          <ul className="grid min-w-0 gap-3">
            {openLactations.map((lactation) => (
              <li className="min-w-0 rounded-xl border border-border bg-background p-4" key={lactation.id}>
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold">{animalLabel(lactation.animalId)} · #{lactation.lactationNumber}</p>
                  <DairyStatusBadge tone={lactation.status === 'active' ? 'success' : 'warning'}>
                    {lactation.status === 'active' ? labels.common.active : labels.operations.dry}
                  </DairyStatusBadge>
                </div>
                <form action={transitionDairyLactationAction} className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
                  <Hidden farmId={farmId} locale={locale} />
                  <input name="lactationId" type="hidden" value={lactation.id} />
                  <label className="text-sm font-medium">
                    {labels.common.status}
                    <SearchableSelect className={`${field} mt-1`} name="targetStatus" defaultValue={lactation.status === 'active' ? 'dry' : 'closed'} required>
                      {lactation.status === 'active' ? <option value="dry">{labels.operations.markDry}</option> : null}
                      <option value="closed">{labels.operations.closeLactation}</option>
                      <option value="cancelled">{labels.operations.cancelLactation}</option>
                    </SearchableSelect>
                  </label>
                  <label className="text-sm font-medium">{labels.operations.transitionDate}<input className={`${field} mt-1`} name="transitionDate" type="date" defaultValue={today} required /></label>
                  <label className="text-sm font-medium sm:col-span-2">{labels.operations.reason}<input className={`${field} mt-1`} name="reason" /></label>
                  <div className="flex justify-end sm:col-span-2"><Submit>{labels.operations.updateLactation}</Submit></div>
                </form>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">{labels.common.empty}</p>}
      </DairyActionModal>

      {/* Modal 8: Finalizar retiradas */}
      <DairyActionModal open={activeModal === 'finishWithdrawals'} title={labels.operations.finishWithdrawals} onClose={() => setActiveModal(null)}>
        {activeExclusions.length > 0 ? (
          <ul className="grid min-w-0 gap-3">
            {activeExclusions.map((exclusion) => (
              <li className="min-w-0 rounded-xl border border-warning/30 bg-warning-muted p-4" key={exclusion.id}>
                <p className="truncate text-sm font-semibold">{animalLabel(exclusion.animalId)}</p>
                <p className="mt-1 break-words text-sm text-muted-foreground">{exclusion.reason}</p>
                <form action={completeMilkExclusionAction} className="mt-3 grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                  <Hidden farmId={farmId} locale={locale} />
                  <input name="exclusionId" type="hidden" value={exclusion.id} />
                  <label className="min-w-0 text-sm font-medium">{labels.operations.actualEndsAt}<input className={`${field} mt-1`} name="actualEndsAt" type="datetime-local" required /></label>
                  <Submit>{labels.operations.finishWithdrawal}</Submit>
                </form>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">{labels.common.empty}</p>}
      </DairyActionModal>
    </section>
  );
}
