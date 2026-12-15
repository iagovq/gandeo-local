'use client';

import { useState } from 'react';
import { ChevronDown, Wheat } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

import {
  assignFeedPlanAction,
  createAnimalFeedOverrideAction,
  createAnimalFeedRecordAction,
  createFeedMovementAction,
  createFeedPlanAction,
  createFeedPlanLineAction,
  createFeedProductAction,
} from '@/app/dashboard/actions';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type {
  AnimalFeedAssignment,
  AnimalFeedOverride,
  AnimalFeedRecord,
  FeedPlan,
  FeedPlanLotAssignment,
  FeedProduct,
  FeedStockMovement,
} from '@/lib/domain/feed/feed.types';
import { feedProductCategories } from '@/lib/domain/feed/feed.types';
import type { Lot } from '@/lib/domain/lots/lot.types';
import type { Locale } from '@/lib/i18n/config';
import { formatShortDate, getTodayInputValue } from '@/lib/i18n/date';
import type { Messages } from '@/lib/i18n/request';
import { useFarmAccess } from '@/components/dashboard/FarmAccessContext';
import { LiquidPill, LiquidSurface } from '@/components/ui/liquid';
import { SearchableSelect } from '@/components/ui/SearchableSelect';

const feedCategoryLabels: Record<string, string> = {
  pasture: 'Pasto',
  hay: 'Hierba seca',
  grass_silage: 'Silo de hierba',
  corn_silage: 'Silo de maíz',
  concentrate: 'Pienso',
  mineral: 'Mineral',
  supplement: 'Suplemento',
  water: 'Agua',
  other: 'Otro',
};

type FeedPanelProps = {
  locale: Locale;
  farmId: string;
  products: FeedProduct[];
  movements: FeedStockMovement[];
  plans: FeedPlan[];
  assignments: AnimalFeedAssignment[];
  lots: Lot[];
  lotAssignments: FeedPlanLotAssignment[];
  overrides: AnimalFeedOverride[];
  records: AnimalFeedRecord[];
  animals: Animal[];
  labels: Messages['dashboard']['feed'];
  message?: string;
  error?: string;
};

function formatDate(value: string, locale: Locale) {
  return formatShortDate(value, locale, { year: true });
}

function getErrorMessage(code: string | undefined, labels: Messages['dashboard']['feed']) {
  if (!code) {
    return null;
  }

  return labels.errors[code as keyof typeof labels.errors] ?? labels.errors.saveError;
}

function getMessage(code: string | undefined, labels: Messages['dashboard']['feed']) {
  if (!code) {
    return null;
  }

  return labels.messages[code as keyof typeof labels.messages] ?? null;
}

export function FeedPanel({
  locale,
  farmId,
  products,
  movements,
  plans,
  assignments,
  lots,
  lotAssignments,
  overrides,
  records,
  animals,
  labels,
  message,
  error,
}: FeedPanelProps) {
  const { canEditFarmData } = useFarmAccess();
  const reduceMotion = useReducedMotion();
  const [isExpanded, setIsExpanded] = useState(Boolean(message || error));
  const [assignmentScope, setAssignmentScope] = useState<'animal' | 'lot'>('lot');
  const [assignmentPlanId, setAssignmentPlanId] = useState('');
  const [assignmentLotId, setAssignmentLotId] = useState('');
  const [assignmentAnimalId, setAssignmentAnimalId] = useState('');
  const successMessage = getMessage(message, labels);
  const errorMessage = getErrorMessage(error, labels);
  const recentMovements = movements.slice(0, 5);
  const totalStock = products.reduce((sum, product) => sum + product.stockKg, 0);
  const recentFeedHistory = [
    ...lotAssignments.map((assignment) => ({
      id: assignment.id,
      date: assignment.startDate,
      title: `${assignment.feedPlanName ?? labels.unknownPlan} · ${assignment.lotName ?? labels.unknownLot}`,
      detail: labels.lotAssignment,
    })),
    ...assignments.map((assignment) => ({
      id: assignment.id,
      date: assignment.startDate,
      title: `${assignment.feedPlanName ?? labels.unknownPlan} · ${assignment.animalLabel ?? labels.unknownAnimal}`,
      detail: labels.animalAssignment,
    })),
    ...overrides.map((override) => ({
      id: override.id,
      date: override.startDate,
      title: `${override.productName ?? labels.unknownProduct} · ${override.animalLabel ?? labels.unknownAnimal}`,
      detail: `${labels.overrideLabel} · ${override.quantityKgPerDay} kg/día`,
    })),
    ...records.map((record) => ({
      id: record.id,
      date: record.recordDate,
      title: `${record.productNameSnapshot ?? labels.unknownProduct} · ${record.quantityKg ?? labels.withoutQuantity}`,
      detail: labels.recordLabel,
    })),
  ].sort((left, right) => right.date.localeCompare(left.date)).slice(0, 6);
  const selectedAssignmentPlan = plans.find((plan) => plan.id === assignmentPlanId);
  const selectedAssignmentTarget = assignmentScope === 'lot'
    ? lots.find((lot) => lot.id === assignmentLotId)?.name
    : animals.find((animal) => animal.id === assignmentAnimalId)?.name || animals.find((animal) => animal.id === assignmentAnimalId)?.earTag;

  return (
    <section className="gandeo-copy-safe rounded-[1.75rem]">
    <LiquidSurface className="gandeo-surface rounded-[1.75rem] border border-border bg-card p-5 shadow-sm dark:shadow-none md:p-6" interactive>
      <button
        type="button"
        data-feed-panel-toggle
        aria-expanded={isExpanded}
        aria-controls="feed-panel-content"
        onClick={() => setIsExpanded((expanded) => !expanded)}
        className="group flex w-full min-w-0 flex-col gap-3 rounded-2xl p-1 text-left gandeo-copy-wrap transition-colors hover:bg-card/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:flex-row md:items-center md:justify-between"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-primary">
            <Wheat className="h-5 w-5" aria-hidden="true" />
            <span className="text-xs font-bold uppercase tracking-[0.18em]">{labels.eyebrow}</span>
          </span>
          <span className="mt-1 block text-2xl font-bold tracking-tight text-foreground">{labels.title}</span>
          <span className="mt-1 block max-w-2xl text-sm leading-6 text-muted-foreground md:line-clamp-2">{labels.description}</span>
        </span>
        <span className="flex w-full shrink-0 items-center justify-between gap-2 md:w-auto">
          <LiquidPill tone="muted" className="flex-1 flex-col items-end gap-1 rounded-2xl px-4 py-2.5 text-right md:flex-none">
            <strong className="gandeo-numeric block whitespace-nowrap text-xl leading-none text-foreground">
              {totalStock.toLocaleString(locale === 'gl' ? 'gl-ES' : 'es-ES')} kg
            </strong>
            <span className="whitespace-nowrap text-xs text-muted-foreground">{labels.totalStock}</span>
          </LiquidPill>
          <motion.span
            animate={{ rotate: isExpanded ? 180 : 0 }}
            transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 26 }}
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-card text-primary shadow-sm transition-colors group-hover:border-primary/50"
          >
            <ChevronDown className="gandeo-motion-chevron h-5 w-5" />
          </motion.span>
        </span>
      </button>

      {successMessage ? (
        <p className="mb-4 rounded-2xl border border-accent/30 bg-success-muted px-4 py-3 text-sm font-medium text-primary">
          {successMessage}
        </p>
      ) : null}

      {errorMessage ? (
        <p className="mb-4 rounded-2xl border border-danger/30 bg-danger-muted px-4 py-3 text-sm font-medium text-danger">
          {errorMessage}
        </p>
      ) : null}

      <AnimatePresence initial={false}>
        {isExpanded ? <motion.div
          key="feed-panel-content"
          id="feed-panel-content"
          data-feed-panel-content
          className="gandeo-motion-accordion overflow-hidden"
          data-open="true"
          initial={reduceMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
          transition={reduceMotion ? { duration: 0 } : { height: { type: 'spring', stiffness: 340, damping: 32 }, opacity: { duration: 0.2 } }}
        >
        <div className="pt-5">
        <div className="grid items-stretch gap-4 xl:grid-cols-2">
        <div data-feed-section className="gandeo-control-surface flex h-full min-h-0 flex-col overflow-y-auto rounded-3xl border border-border bg-background p-4 xl:h-[28rem]">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-base font-bold text-foreground">{labels.products}</h3>
            {canEditFarmData ? <details>
              <summary className="cursor-pointer list-none rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
                + {labels.addProduct}
              </summary>
              <form action={createFeedProductAction} className="mt-3 grid gap-3 rounded-2xl border border-border bg-card p-4 md:grid-cols-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="farmId" value={farmId} />
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.name}</span>
                  <input name="name" required className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">Tipo</span>
                  <SearchableSelect name="category" defaultValue="other" className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25">
                    {feedProductCategories.map((value) => <option key={value} value={value}>{feedCategoryLabels[value]}</option>)}
                  </SearchableSelect>
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.supplier}</span>
                  <input name="supplierName" className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.dailyConsumption}</span>
                  <input name="dailyConsumptionKg" inputMode="decimal" className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                </label>
                <label className="block md:col-span-2">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.notes}</span>
                  <textarea name="notes" rows={2} className="w-full rounded-2xl border border-border bg-card px-3 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                </label>
                <button className="h-10 w-fit rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">
                  {labels.saveProduct}
                </button>
              </form>
            </details> : null}
          </div>

          {products.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border bg-muted p-5 text-sm text-muted-foreground">
              {labels.emptyProducts}
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {products.map((product) => (
                <div key={product.id} className="rounded-2xl border border-border bg-card p-4">
                  <p className="font-semibold text-foreground">{product.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {product.supplierName || labels.noSupplier}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                    <span className="rounded-xl bg-muted px-3 py-2">
                      <strong className="block text-foreground">{product.stockKg.toFixed(0)} kg</strong>
                      <span className="text-xs text-muted-foreground">{labels.stock}</span>
                    </span>
                    <span className="rounded-xl bg-muted px-3 py-2">
                      <strong className="block text-foreground">
                        {product.estimatedDaysRemaining ?? '-'}
                      </strong>
                      <span className="text-xs text-muted-foreground">{labels.daysRemaining}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div data-feed-section className="gandeo-control-surface flex h-full min-h-0 flex-col overflow-y-auto rounded-3xl border border-border bg-background p-4 xl:h-[28rem]">
          <h3 className="text-base font-bold text-foreground">{labels.newMovement}</h3>
          {canEditFarmData ? <form action={createFeedMovementAction} className="mt-4 grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="farmId" value={farmId} />
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-foreground">{labels.product}</span>
              <SearchableSelect name="productId" required className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25">
                <option value="">{labels.chooseProduct}</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>{product.name}</option>
                ))}
              </SearchableSelect>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-foreground">{labels.type}</span>
              <SearchableSelect name="type" defaultValue="in" className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25">
                  <option value="in">{labels.typeLabels.in}</option>
                  <option value="out">{labels.typeLabels.out}</option>
                  <option value="adjustment">{labels.typeLabels.adjustment}</option>
              </SearchableSelect>
              </label>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-foreground">{labels.quantity}</span>
                <input name="quantityKg" inputMode="decimal" required className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
              </label>
            </div>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-foreground">{labels.date}</span>
              <input type="date" name="movementDate" defaultValue={getTodayInputValue()} className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-foreground">Coste unitario</span>
              <input name="unitCostEur" inputMode="decimal" placeholder="€/kg" className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
            </label>
            <button className="h-10 w-fit rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">
              {labels.saveMovement}
            </button>
          </form> : null}

          {recentMovements.length > 0 ? (
            <div className="mt-5 space-y-2">
              {recentMovements.map((movement) => {
                const product = products.find((item) => item.id === movement.productId);

                return (
                  <div key={movement.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3 py-2 text-sm">
                    <span>
                      <span className="block font-semibold text-foreground">{product?.name ?? '-'}</span>
                      <span className="text-xs text-muted-foreground">{formatDate(movement.movementDate, locale)}</span>
                    </span>
                    <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
                      {labels.typeLabels[movement.type]} · {movement.quantityKg} kg
                    </span>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-4 grid items-stretch gap-4 xl:grid-cols-2">
        <div data-feed-section className="gandeo-control-surface flex h-full min-h-0 flex-col overflow-y-auto rounded-3xl border border-border bg-background p-4 xl:h-[28rem]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-foreground">{labels.plansTitle}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{labels.plansDescription}</p>
            </div>
            {canEditFarmData ? <details className="shrink-0">
              <summary className="cursor-pointer list-none rounded-full bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground">+ {labels.addPlan}</summary>
              <form action={createFeedPlanAction} className="mt-3 grid gap-3 rounded-2xl border border-border bg-card p-4">
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="farmId" value={farmId} />
                <input name="name" required placeholder={labels.planName} className="h-11 rounded-2xl border border-border bg-card px-3 text-sm text-foreground" />
                <SearchableSelect name="stage" defaultValue="custom" className="h-11 rounded-2xl border border-border bg-card px-3 text-sm text-foreground">
                  {Object.entries(labels.stageLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </SearchableSelect>
                <textarea name="notes" rows={2} placeholder={labels.notes} className="rounded-2xl border border-border bg-card px-3 py-3 text-sm text-foreground" />
                <button className="h-10 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">{labels.savePlan}</button>
              </form>
            </details> : null}
          </div>
          {plans.length === 0 ? <p className="mt-4 rounded-2xl border border-dashed border-border bg-muted p-4 text-sm text-muted-foreground">{labels.emptyPlans}</p> : (
            <div className="mt-4 grid gap-3">
              {plans.map((plan) => <article key={plan.id} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3"><div><p className="font-semibold text-foreground">{plan.name}</p><p className="mt-1 text-xs text-muted-foreground">{labels.stageLabels[plan.stage]} · {plan.lines.length} {labels.lines}</p></div><span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">{plan.active ? labels.active : labels.inactive}</span></div>
                {plan.lines.length > 0 ? <ul className="mt-3 space-y-1 text-xs text-muted-foreground">{plan.lines.slice(0, 4).map((line) => <li key={line.id}>{line.productName ?? labels.unknownProduct} · {line.quantityKgPerDay ? `${line.quantityKgPerDay} ${line.quantityUnit}` : labels.withoutQuantity} · {labels.frequencyLabels[line.frequency]}</li>)}</ul> : <p className="mt-3 text-xs text-muted-foreground">{labels.noLines}</p>}
                {canEditFarmData ? <form action={createFeedPlanLineAction} className="mt-3 grid gap-2 sm:grid-cols-2"><input type="hidden" name="locale" value={locale} /><input type="hidden" name="farmId" value={farmId} /><input type="hidden" name="feedPlanId" value={plan.id} /><SearchableSelect required name="feedProductId" className="h-10 min-w-0 rounded-xl border border-border bg-background px-2 text-xs text-foreground"><option value="">{labels.product}</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</SearchableSelect><input name="quantityKgPerDay" inputMode="decimal" placeholder={labels.quantityPerDay} className="h-10 rounded-xl border border-border bg-background px-2 text-xs text-foreground" /><SearchableSelect name="feedFrequency" defaultValue="daily" className="h-10 min-w-0 rounded-xl border border-border bg-background px-2 text-xs text-foreground">{Object.entries(labels.frequencyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect><SearchableSelect name="feedQuantityScope" defaultValue="animal" className="h-10 min-w-0 rounded-xl border border-border bg-background px-2 text-xs text-foreground">{Object.entries(labels.scopeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SearchableSelect><input name="feedSchedule" placeholder={labels.schedule} className="h-10 min-w-0 rounded-xl border border-border bg-background px-2 text-xs text-foreground sm:col-span-2" /><button className="h-10 w-fit rounded-xl border border-primary px-3 text-xs font-semibold text-primary sm:col-span-2">+ {labels.addLine}</button></form> : null}
              </article>)}
            </div>
          )}
        </div>

        <div data-feed-section className="gandeo-control-surface flex h-full min-h-0 flex-col overflow-y-auto rounded-3xl border border-border bg-background p-4 xl:h-[28rem]">
          <h3 className="text-base font-bold text-foreground">{labels.assignmentTitle}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{labels.assignmentDescription}</p>
          {canEditFarmData ? <form action={assignFeedPlanAction} className="mt-4 grid gap-3">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="farmId" value={farmId} />
            <SearchableSelect required name="feedPlanId" className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground" value={assignmentPlanId} onValueChange={setAssignmentPlanId}><option value="">{labels.choosePlan}</option>{plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}</SearchableSelect>
            <div className="grid grid-cols-2 gap-1 rounded-2xl border border-border bg-card p-1">
              <button type="button" onClick={() => setAssignmentScope('lot')} className={`h-9 rounded-xl text-xs font-semibold transition ${assignmentScope === 'lot' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>{labels.scopeLot}</button>
              <button type="button" onClick={() => setAssignmentScope('animal')} className={`h-9 rounded-xl text-xs font-semibold transition ${assignmentScope === 'animal' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>{labels.scopeAnimal}</button>
            </div>
            <input type="hidden" name="assignmentScope" value={assignmentScope} />
                {assignmentScope === 'lot' ? <SearchableSelect required name="lotId" value={assignmentLotId} onValueChange={setAssignmentLotId} className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground"><option value="">{labels.chooseLot}</option>{lots.map((lot) => <option key={lot.id} value={lot.id}>{lot.name}</option>)}</SearchableSelect> : <SearchableSelect required name="animalId" value={assignmentAnimalId} onValueChange={setAssignmentAnimalId} className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground"><option value="">{labels.chooseAnimal}</option>{animals.map((animal) => <option key={animal.id} value={animal.id}>{animal.earTag}{animal.name ? ` · ${animal.name}` : ''}</option>)}</SearchableSelect>}
                <div className="grid min-w-0 gap-3 sm:grid-cols-2"><input type="date" name="startDate" defaultValue={getTodayInputValue()} className="h-11 w-full min-w-0 rounded-2xl border border-border bg-card px-3 text-sm text-foreground" /><input type="date" name="endDate" className="h-11 w-full min-w-0 rounded-2xl border border-border bg-card px-3 text-sm text-foreground" /></div>
                <div data-feed-assignment-preview className="rounded-2xl border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
                  <p className="font-bold uppercase tracking-[0.14em] text-primary">{labels.assignmentPreview}</p>
                  <p className="mt-2 text-sm font-semibold text-foreground">{selectedAssignmentPlan?.name ?? labels.choosePlan} · {selectedAssignmentTarget ?? (assignmentScope === 'lot' ? labels.chooseLot : labels.chooseAnimal)}</p>
                  {selectedAssignmentPlan?.lines.length ? <ul className="mt-2 space-y-1">{selectedAssignmentPlan.lines.slice(0, 4).map((line) => <li key={line.id}>{line.productName ?? labels.unknownProduct} · {line.quantityKgPerDay ? `${line.quantityKgPerDay} ${line.quantityUnit}` : labels.withoutQuantity} · {labels.frequencyLabels[line.frequency]}</li>)}</ul> : <p className="mt-1">{labels.previewEmpty}</p>}
                </div>
                <label className="flex items-start gap-2 text-xs text-muted-foreground"><input required type="checkbox" name="confirmAssignment" className="h-4 w-4 rounded border-border accent-[var(--color-primary)]" /> <span>{labels.confirmAssignment}</span></label>
                <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" name="replaceExisting" className="h-4 w-4 rounded border-border accent-[var(--color-primary)]" /> {labels.replaceExisting}</label>
            <button className="h-10 w-fit rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">{labels.assign}</button>
          </form> : null}
          {assignments.length > 0 || lotAssignments.length > 0 ? <div className="mt-4 space-y-2">{[...lotAssignments.map((assignment) => ({ id: assignment.id, label: assignment.lotName ?? labels.unknownLot, plan: assignment.feedPlanName ?? labels.unknownPlan, date: assignment.startDate, scope: labels.scopeLot })), ...assignments.map((assignment) => ({ id: assignment.id, label: assignment.animalLabel ?? labels.unknownAnimal, plan: assignment.feedPlanName ?? labels.unknownPlan, date: assignment.startDate, scope: labels.scopeAnimal }))].slice(0, 6).map((assignment) => <div key={assignment.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3 py-2 text-xs"><span><span className="block font-semibold text-foreground">{assignment.label}</span><span className="text-muted-foreground">{assignment.scope}</span></span><span className="text-right text-muted-foreground">{assignment.plan}<br />{assignment.date}</span></div>)}</div> : <p className="mt-4 text-sm text-muted-foreground">{labels.emptyAssignments}</p>}
          {canEditFarmData && animals.length > 0 ? <details className="mt-4"><summary className="cursor-pointer list-none text-sm font-semibold text-primary">+ {labels.recordIndividual}</summary><form action={createAnimalFeedRecordAction} className="mt-3 grid gap-3 rounded-2xl border border-border bg-card p-4"><input type="hidden" name="locale" value={locale} /><input type="hidden" name="farmId" value={farmId} /><SearchableSelect required name="animalId" className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground"><option value="">{labels.chooseAnimal}</option>{animals.map((animal) => <option key={animal.id} value={animal.id}>{animal.earTag}</option>)}</SearchableSelect><SearchableSelect name="feedProductId" className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground"><option value="">{labels.optionalProduct}</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</SearchableSelect><input name="quantityKg" inputMode="decimal" placeholder={labels.optionalQuantity} className="h-11 w-full min-w-0 rounded-2xl border border-border bg-card px-3 text-sm text-foreground" /><input name="optionCode" placeholder={labels.optionCode} className="h-11 w-full min-w-0 rounded-2xl border border-border bg-card px-3 text-sm text-foreground" /><textarea name="notes" rows={2} placeholder={labels.notes} className="w-full rounded-2xl border border-border bg-card px-3 py-3 text-sm text-foreground" /><button className="h-10 w-fit rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">{labels.saveRecord}</button></form></details> : null}
          {canEditFarmData && animals.length > 0 ? <details className="mt-4"><summary className="cursor-pointer list-none text-sm font-semibold text-primary">+ {labels.overrideTitle}</summary><form action={createAnimalFeedOverrideAction} className="mt-3 grid gap-3 rounded-2xl border border-border bg-card p-4"><input type="hidden" name="locale" value={locale} /><input type="hidden" name="farmId" value={farmId} /><SearchableSelect required name="animalId" className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground"><option value="">{labels.chooseAnimal}</option>{animals.map((animal) => <option key={animal.id} value={animal.id}>{animal.earTag}</option>)}</SearchableSelect><SearchableSelect required name="feedProductId" className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground"><option value="">{labels.chooseProduct}</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</SearchableSelect><div className="grid gap-3 sm:grid-cols-2"><input required name="quantityKgPerDay" inputMode="decimal" placeholder={labels.quantityPerDay} className="h-11 w-full min-w-0 rounded-2xl border border-border bg-background px-3 text-sm text-foreground" /><input type="date" name="startDate" defaultValue={getTodayInputValue()} className="h-11 w-full min-w-0 rounded-2xl border border-border bg-background px-3 text-sm text-foreground" /></div><input name="reason" placeholder={labels.reason} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground" /><label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" name="replaceExisting" className="h-4 w-4 rounded border-border accent-[var(--color-primary)]" /> {labels.replaceExisting}</label><button className="h-10 w-fit rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">{labels.createOverride}</button></form></details> : null}
          {recentFeedHistory.length > 0 ? <div className="mt-5 border-t border-border pt-4"><p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">{labels.timelineTitle}</p><div className="mt-3 space-y-2">{recentFeedHistory.map((entry) => <div key={`${entry.detail}-${entry.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3 py-2 text-xs"><span><span className="block font-semibold text-foreground">{entry.title}</span><span className="text-muted-foreground">{entry.detail}</span></span><span className="shrink-0 text-muted-foreground">{entry.date}</span></div>)}</div></div> : null}
        </div>
      </div>
        </div>
        </motion.div> : null}
      </AnimatePresence>
    </LiquidSurface>
    </section>
  );
}
