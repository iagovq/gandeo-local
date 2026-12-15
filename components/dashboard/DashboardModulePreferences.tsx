'use client';

import { useRef, useState, useTransition, type PointerEvent } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, LayoutGrid, RotateCcw } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';

import {
  resetDashboardModulePreferencesAction,
  saveDashboardModulePreferencesAction,
} from '@/app/dashboard/module-preferences.actions';
import { ActionButton } from '@/components/ui/ActionButton';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';
import type {
  DashboardModuleId,
  DashboardModulePreference,
} from '@/lib/domain/dashboard/dashboard-module.types';

type ModuleLayoutLabels = Messages['dashboard']['settings']['preferences']['moduleLayout'];

export type DashboardModuleDescriptor = {
  id: DashboardModuleId;
  name: string;
  description: string;
};

type DashboardModulePreferencesProps = {
  locale: Locale;
  farmId?: string;
  farmName?: string;
  modules: readonly DashboardModuleDescriptor[];
  preferences: DashboardModulePreference;
  labels: ModuleLayoutLabels;
};

type PreferenceState = {
  moduleOrder: DashboardModuleId[];
  hiddenModules: DashboardModuleId[];
  isCustomized: boolean;
};

function getFingerprint(
  moduleOrder: readonly DashboardModuleId[],
  hiddenModules: readonly DashboardModuleId[],
) {
  return moduleOrder.join('|') + '::' + hiddenModules.join('|');
}

function reorderModules(
  currentOrder: readonly DashboardModuleId[],
  draggedModuleId: DashboardModuleId,
  targetModuleId: DashboardModuleId,
) {
  const draggedIndex = currentOrder.indexOf(draggedModuleId);
  const targetIndex = currentOrder.indexOf(targetModuleId);
  if (draggedIndex < 0 || targetIndex < 0 || draggedIndex === targetIndex) {
    return [...currentOrder];
  }

  const nextOrder = [...currentOrder];
  const [movedModule] = nextOrder.splice(draggedIndex, 1);
  nextOrder.splice(targetIndex, 0, movedModule);
  return nextOrder;
}

export function DashboardModulePreferences({
  locale,
  farmId,
  farmName,
  modules,
  preferences,
  labels,
}: DashboardModulePreferencesProps) {
  const [moduleOrder, setModuleOrder] = useState<DashboardModuleId[]>(() => [...preferences.moduleOrder]);
  const [hiddenModules, setHiddenModules] = useState<DashboardModuleId[]>(() => [...preferences.hiddenModules]);
  const [baseline, setBaseline] = useState<PreferenceState>(() => ({
    moduleOrder: [...preferences.moduleOrder],
    hiddenModules: [...preferences.hiddenModules],
    isCustomized: preferences.isCustomized,
  }));
  const [status, setStatus] = useState<'idle' | 'saved' | 'restored' | 'error'>('idle');
  const [pendingAction, setPendingAction] = useState<'save' | 'reset' | null>(null);
  const [draggedModuleId, setDraggedModuleId] = useState<DashboardModuleId | null>(null);
  const [dragOverModuleId, setDragOverModuleId] = useState<DashboardModuleId | null>(null);
  const activePointerId = useRef<number | null>(null);
  const draggedModuleRef = useRef<DashboardModuleId | null>(null);
  const dragOverModuleRef = useRef<DashboardModuleId | null>(null);
  const reduceMotion = useReducedMotion();
  const [, startTransition] = useTransition();

  const visibleCount = moduleOrder.length - hiddenModules.length;
  const isDirty = getFingerprint(moduleOrder, hiddenModules)
    !== getFingerprint(baseline.moduleOrder, baseline.hiddenModules);
  const hasCustomLayout = baseline.isCustomized || isDirty;
  const moduleMap = new Map(modules.map((module) => [module.id, module]));

  function moveModule(moduleId: DashboardModuleId, direction: -1 | 1) {
    setModuleOrder((currentOrder) => {
      const currentIndex = currentOrder.indexOf(moduleId);
      const nextIndex = currentIndex + direction;
      if (currentIndex < 0 || nextIndex < 0 || nextIndex >= currentOrder.length) {
        return currentOrder;
      }

      const nextOrder = [...currentOrder];
      const [movedModule] = nextOrder.splice(currentIndex, 1);
      nextOrder.splice(nextIndex, 0, movedModule);
      return nextOrder;
    });
    setStatus('idle');
  }

  function toggleModule(moduleId: DashboardModuleId) {
    const isVisible = !hiddenModules.includes(moduleId);
    // Never hide the last visible module.
    if (isVisible && visibleCount <= 1) return;

    setHiddenModules((currentHiddenModules) => (
      isVisible
        ? [...currentHiddenModules, moduleId]
        : currentHiddenModules.filter((hiddenModuleId) => hiddenModuleId !== moduleId)
    ));
    setStatus('idle');
  }

  function handleDragPointerDown(event: PointerEvent<HTMLButtonElement>, moduleId: DashboardModuleId) {
    if (pendingAction !== null || event.button !== 0) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    activePointerId.current = event.pointerId;
    draggedModuleRef.current = moduleId;
    dragOverModuleRef.current = moduleId;
    setDraggedModuleId(moduleId);
    setDragOverModuleId(moduleId);
  }

  function handleDragPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const draggedId = draggedModuleRef.current;
    if (activePointerId.current !== event.pointerId || !draggedId) return;

    event.preventDefault();
    const row = document.elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-dashboard-module-row]');
    const targetModuleId = row?.dataset.moduleId as DashboardModuleId | undefined;
    if (targetModuleId && moduleMap.has(targetModuleId) && dragOverModuleRef.current !== targetModuleId) {
      dragOverModuleRef.current = targetModuleId;
      setDragOverModuleId(targetModuleId);
      if (targetModuleId !== draggedId) {
        setModuleOrder((currentOrder) => reorderModules(currentOrder, draggedId, targetModuleId));
        setStatus('idle');
      }
    }
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    if (activePointerId.current !== event.pointerId) return;

    event.preventDefault();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    activePointerId.current = null;
    draggedModuleRef.current = null;
    dragOverModuleRef.current = null;
    setDraggedModuleId(null);
    setDragOverModuleId(null);
  }

  function save() {
    if (!farmId || pendingAction) return;

    setPendingAction('save');
    setStatus('idle');
    startTransition(async () => {
      try {
        const result = await saveDashboardModulePreferencesAction({
          locale,
          farmId,
          moduleOrder,
          hiddenModules,
        });

        if (!result.ok) {
          setStatus('error');
          return;
        }

        setModuleOrder([...result.preferences.moduleOrder]);
        setHiddenModules([...result.preferences.hiddenModules]);
        setBaseline({
          moduleOrder: [...result.preferences.moduleOrder],
          hiddenModules: [...result.preferences.hiddenModules],
          isCustomized: result.preferences.isCustomized,
        });
        setStatus('saved');
      } catch {
        setStatus('error');
      } finally {
        setPendingAction(null);
      }
    });
  }

  function reset() {
    if (!farmId || pendingAction) return;

    setPendingAction('reset');
    setStatus('idle');
    startTransition(async () => {
      try {
        const result = await resetDashboardModulePreferencesAction({ locale, farmId });

        if (!result.ok) {
          setStatus('error');
          return;
        }

        setModuleOrder([...result.preferences.moduleOrder]);
        setHiddenModules([...result.preferences.hiddenModules]);
        setBaseline({
          moduleOrder: [...result.preferences.moduleOrder],
          hiddenModules: [...result.preferences.hiddenModules],
          isCustomized: result.preferences.isCustomized,
        });
        setStatus('restored');
      } catch {
        setStatus('error');
      } finally {
        setPendingAction(null);
      }
    });
  }

  if (!farmId) {
    return (
      <section aria-labelledby="dashboard-module-layout-title">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 id="dashboard-module-layout-title" className="font-bold text-foreground">
              {labels.title}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">{labels.noFarm}</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="dashboard-module-layout-title" aria-busy={pendingAction !== null}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 id="dashboard-module-layout-title" className="font-bold text-foreground">
              {labels.title}
            </h3>
            <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
              {labels.description}
            </p>
            <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {labels.farmLabel}: <span className="normal-case tracking-normal text-foreground">{farmName ?? labels.noFarm}</span>
            </p>
          </div>
        </div>
        <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-muted-foreground">
          {hasCustomLayout ? labels.custom : labels.recommended}
        </span>
      </div>

      <ol className="mt-6 grid gap-3" aria-label={labels.title}>
        {moduleOrder.map((moduleId, index) => {
          const moduleDescriptor = moduleMap.get(moduleId);
          if (!moduleDescriptor) return null;

          const isVisible = !hiddenModules.includes(moduleId);
          const isLastVisible = isVisible && visibleCount <= 1;
          const moduleStateClasses = isVisible
            ? 'border-border bg-background'
            : 'border-border/60 bg-muted/30 opacity-75';
          const visibilityClasses = isVisible
            ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/20'
            : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground';

          return (
            <motion.li
              key={moduleId}
              data-dashboard-module-row
              data-module-id={moduleId}
              layout={!reduceMotion}
              animate={{ scale: draggedModuleId === moduleId ? 1.02 : 1 }}
              transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 36, mass: 0.7 }}
              style={{ zIndex: draggedModuleId === moduleId ? 10 : undefined }}
              className={'flex min-w-0 flex-col gap-3 rounded-2xl border p-4 transition-[border-color,box-shadow,background-color] sm:flex-row sm:items-center sm:justify-between ' + moduleStateClasses + (dragOverModuleId === moduleId && draggedModuleId !== moduleId ? ' ring-2 ring-primary/45' : '') + (draggedModuleId === moduleId ? ' z-10 border-primary/60 shadow-xl shadow-primary/10' : '')}
            >
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  data-dashboard-module-drag-handle
                  aria-label={labels.drag + ' ' + moduleDescriptor.name}
                  aria-pressed={draggedModuleId === moduleId}
                  disabled={pendingAction !== null}
                  onPointerDown={(event) => handleDragPointerDown(event, moduleId)}
                  onPointerMove={handleDragPointerMove}
                  onPointerUp={finishDrag}
                  onPointerCancel={finishDrag}
                  className="gandeo-touch-target grid h-10 w-10 shrink-0 touch-none cursor-grab place-items-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <GripVertical className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-sm font-bold text-muted-foreground">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h4 className="truncate font-semibold text-foreground">{moduleDescriptor.name}</h4>
                  <p className="truncate text-sm text-muted-foreground">{moduleDescriptor.description}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                <button
                  type="button"
                  aria-pressed={isVisible}
                  aria-label={(isVisible ? labels.hide : labels.show) + ' ' + moduleDescriptor.name}
                  aria-disabled={isLastVisible || undefined}
                  disabled={isLastVisible || pendingAction !== null}
                  onClick={() => toggleModule(moduleId)}
                  className={'gandeo-touch-target inline-flex min-h-10 items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold transition-colors active:scale-[0.98] motion-reduce:transform-none ' + visibilityClasses}
                >
                  {isVisible ? <Eye className="h-4 w-4" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}
                  <span>{isVisible ? labels.visible : labels.hidden}</span>
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={labels.moveUp + ' ' + moduleDescriptor.name}
                    disabled={index === 0 || pendingAction !== null}
                    onClick={() => moveModule(moduleId, -1)}
                    className="gandeo-touch-target grid h-10 w-10 place-items-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={labels.moveDown + ' ' + moduleDescriptor.name}
                    disabled={index === moduleOrder.length - 1 || pendingAction !== null}
                    onClick={() => moveModule(moduleId, 1)}
                    className="gandeo-touch-target grid h-10 w-10 place-items-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </motion.li>
          );
        })}
      </ol>

      <div className="mt-6 flex flex-col gap-3 border-t border-border/70 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
          {status === 'saved' ? labels.saved : null}
          {status === 'restored' ? labels.restored : null}
          {status === 'error' ? labels.error : null}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <ActionButton
            variant="quiet"
            icon={<RotateCcw className="h-4 w-4" />}
            pending={pendingAction === 'reset'}
            disabled={(!hasCustomLayout && !isDirty) || pendingAction !== null}
            onClick={reset}
          >
            {pendingAction === 'reset' ? labels.restoring : labels.restore}
          </ActionButton>
          <ActionButton
            variant="primary"
            pending={pendingAction === 'save'}
            disabled={!isDirty || pendingAction !== null}
            onClick={save}
          >
            {pendingAction === 'save' ? labels.saving : labels.save}
          </ActionButton>
        </div>
      </div>
    </section>
  );
}
