'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronsDown,
  ChevronsUp,
  Eye,
  EyeOff,
  GripVertical,
  LoaderCircle,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

import {
  resetDashboardViewPreferenceAction,
  saveDashboardViewPreferenceAction,
} from '@/app/dashboard/view-preferences.actions';
import type {
  DashboardViewId,
  DashboardViewLayoutItem,
  DashboardViewModuleId,
  DashboardViewPreference,
} from '@/lib/domain/dashboard/dashboard-view.types';
import type { Messages } from '@/lib/i18n/request';

type ViewEditorLabels = Messages['dashboard']['viewEditor'];
type LayoutItemId = DashboardViewLayoutItem['id'];
type HeadingLayoutItem = Extract<DashboardViewLayoutItem, { kind: 'heading' }>;

export type DashboardViewHeadingDescriptor = {
  id: string;
  eyebrow?: string;
  title: string;
  description?: string;
  editable: boolean;
  className?: string;
};

export type DashboardViewModuleDescriptor = {
  id: DashboardViewModuleId;
  name: string;
  description: string;
  content: ReactNode;
  className?: string;
  sectionStart?: DashboardViewHeadingDescriptor;
};

type DashboardViewEditorProps = {
  locale: string;
  farmId: string;
  viewId: DashboardViewId;
  preferences: DashboardViewPreference;
  modules: readonly DashboardViewModuleDescriptor[];
  labels: ViewEditorLabels;
  initialEditing?: boolean;
  gridClassName?: string;
};

type PendingAction = 'save' | 'restore' | null;

function getInitialLayoutItems(preferences: DashboardViewPreference): DashboardViewLayoutItem[] {
  if (preferences.layoutItems.length > 0) {
    return preferences.layoutItems.map((item) => ({ ...item }));
  }

  return preferences.moduleOrder.map((id) => ({
    kind: 'module',
    id,
    hidden: preferences.hiddenModules.includes(id),
  }));
}

function getFingerprint(layoutItems: readonly DashboardViewLayoutItem[]) {
  return JSON.stringify(layoutItems);
}

function clearEditViewQuery() {
  if (typeof window === 'undefined') return;

  const url = new URL(window.location.href);
  if (!url.searchParams.has('editView')) return;

  url.searchParams.delete('editView');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

function reorderLayoutItems(
  currentItems: readonly DashboardViewLayoutItem[],
  draggedItemId: LayoutItemId,
  targetItemId: LayoutItemId,
) {
  const draggedIndex = currentItems.findIndex((item) => item.id === draggedItemId);
  const targetIndex = currentItems.findIndex((item) => item.id === targetItemId);

  if (draggedIndex < 0 || targetIndex < 0 || draggedIndex === targetIndex) {
    return [...currentItems];
  }

  const nextItems = [...currentItems];
  const [movedItem] = nextItems.splice(draggedIndex, 1);
  nextItems.splice(targetIndex, 0, movedItem);
  return nextItems;
}

function moveLayoutItem(
  currentItems: readonly DashboardViewLayoutItem[],
  itemId: LayoutItemId,
  targetIndex: number,
) {
  const currentIndex = currentItems.findIndex((item) => item.id === itemId);
  if (currentIndex < 0) return [...currentItems];

  const nextItems = [...currentItems];
  const [movedItem] = nextItems.splice(currentIndex, 1);
  const boundedIndex = Math.min(Math.max(targetIndex, 0), nextItems.length);
  nextItems.splice(boundedIndex, 0, movedItem);
  return nextItems;
}

function isHeadingItem(item: DashboardViewLayoutItem): item is HeadingLayoutItem {
  return item.kind === 'heading';
}

function getHeadingTitle(
  item: HeadingLayoutItem,
  descriptor: DashboardViewHeadingDescriptor | undefined,
  labels: ViewEditorLabels,
) {
  if (item.builtIn) {
    return item.textOverride ?? descriptor?.title ?? item.id;
  }

  return item.text || labels.headingPlaceholder;
}

function createCustomHeadingId() {
  const randomId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `custom-heading:${randomId}` as const;
}

export function DashboardViewEditor({
  locale,
  farmId,
  viewId,
  preferences,
  modules,
  labels,
  initialEditing = false,
  gridClassName = 'grid-cols-1 gap-5 md:grid-cols-2',
}: DashboardViewEditorProps) {
  const [isEditing, setIsEditing] = useState(initialEditing);
  const [layoutItems, setLayoutItems] = useState<DashboardViewLayoutItem[]>(() => getInitialLayoutItems(preferences));
  const [baseline, setBaseline] = useState<DashboardViewLayoutItem[]>(() => getInitialLayoutItems(preferences));
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [draggedItemId, setDraggedItemId] = useState<LayoutItemId | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<LayoutItemId | null>(null);
  const [editingHeadingId, setEditingHeadingId] = useState<LayoutItemId | null>(null);
  const [headingDraft, setHeadingDraft] = useState('');
  const activePointerId = useRef<number | null>(null);
  const draggedItemRef = useRef<LayoutItemId | null>(null);
  const dragOverItemRef = useRef<LayoutItemId | null>(null);
  const headingInputRef = useRef<HTMLInputElement | null>(null);
  const reduceMotion = useReducedMotion();
  const moduleMap = new Map(modules.map((moduleDescriptor) => [moduleDescriptor.id, moduleDescriptor]));
  const headingMap = new Map<string, DashboardViewHeadingDescriptor>();
  for (const moduleDescriptor of modules) {
    if (moduleDescriptor.sectionStart) headingMap.set(moduleDescriptor.sectionStart.id, moduleDescriptor.sectionStart);
  }

  const visibleModuleCount = layoutItems.filter(
    (item) => item.kind === 'module' && !item.hidden,
  ).length;
  const isDirty = getFingerprint(layoutItems) !== getFingerprint(baseline);

  useEffect(() => {
    if (editingHeadingId) headingInputRef.current?.focus();
  }, [editingHeadingId]);

  useEffect(() => {
    function handleInstantEditViewRequest() {
      setIsEditing(true);
      setStatusMessage(null);
    }

    window.addEventListener('gandeo:dashboard-edit-view', handleInstantEditViewRequest);
    return () => window.removeEventListener('gandeo:dashboard-edit-view', handleInstantEditViewRequest);
  }, []);

  function cancelEditing() {
    setLayoutItems(baseline.map((item) => ({ ...item })));
    setDraggedItemId(null);
    setDragOverItemId(null);
    setEditingHeadingId(null);
    setHeadingDraft('');
    setStatusMessage(null);
    setIsEditing(false);
    clearEditViewQuery();
  }

  function moveByKeyboard(itemId: LayoutItemId, targetIndex: number) {
    setLayoutItems((currentItems) => moveLayoutItem(currentItems, itemId, targetIndex));
    setStatusMessage(null);
  }

  function handleItemKeyDown(event: KeyboardEvent<HTMLButtonElement>, itemId: LayoutItemId) {
    if (pendingAction !== null) return;

    const currentIndex = layoutItems.findIndex((item) => item.id === itemId);
    if (currentIndex < 0) return;

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveByKeyboard(itemId, currentIndex - 1);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveByKeyboard(itemId, currentIndex + 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      moveByKeyboard(itemId, 0);
    } else if (event.key === 'End') {
      event.preventDefault();
      moveByKeyboard(itemId, layoutItems.length - 1);
    }
  }

  function toggleLayoutItem(itemId: LayoutItemId) {
    if (pendingAction !== null) return;

    const item = layoutItems.find((candidate) => candidate.id === itemId);
    if (!item) return;

    if (item.kind === 'module' && !item.hidden && visibleModuleCount <= 1) {
      setStatusMessage(labels.cannotHideLast);
      return;
    }

    setLayoutItems((currentItems) => currentItems.map((candidate) => (
      candidate.id === itemId ? { ...candidate, hidden: !candidate.hidden } : candidate
    )));
    setStatusMessage(null);
  }

  function handleDragPointerDown(event: PointerEvent<HTMLButtonElement>, itemId: LayoutItemId) {
    if (pendingAction !== null || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    activePointerId.current = event.pointerId;
    draggedItemRef.current = itemId;
    dragOverItemRef.current = itemId;
    setDraggedItemId(itemId);
    setDragOverItemId(itemId);
    setStatusMessage(null);
  }

  function handleDragPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const draggedId = draggedItemRef.current;
    if (activePointerId.current !== event.pointerId || !draggedId) return;
    event.preventDefault();

    const row = document.elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-dashboard-view-item]');
    const targetItemId = row?.dataset.layoutItemId as LayoutItemId | undefined;

    if (targetItemId && layoutItems.some((item) => item.id === targetItemId) && dragOverItemRef.current !== targetItemId) {
      dragOverItemRef.current = targetItemId;
      setDragOverItemId(targetItemId);
      if (targetItemId !== draggedId) {
        setLayoutItems((currentItems) => reorderLayoutItems(currentItems, draggedId, targetItemId));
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
    draggedItemRef.current = null;
    dragOverItemRef.current = null;
    setDraggedItemId(null);
    setDragOverItemId(null);
  }

  function startHeadingEdit(item: HeadingLayoutItem) {
    if (pendingAction !== null) return;
    const descriptor = item.builtIn ? headingMap.get(item.id) : undefined;
    setEditingHeadingId(item.id);
    setHeadingDraft(getHeadingTitle(item, descriptor, labels));
    setStatusMessage(null);
  }

  function updateHeadingText(text: string) {
    setHeadingDraft(text);
  }

  function commitHeadingEdit() {
    if (!editingHeadingId) return;
    const text = headingDraft.trim();
    if (!text) {
      setStatusMessage(labels.headingEmpty);
      return;
    }
    if (text.length > 80) {
      setStatusMessage(labels.headingTooLong);
      return;
    }

    const editingItem = layoutItems.find((item) => item.id === editingHeadingId);
    const descriptor = editingItem && isHeadingItem(editingItem) && editingItem.builtIn
      ? headingMap.get(editingItem.id)
      : undefined;

    setLayoutItems((currentItems) => currentItems.map((item) => {
      if (item.id !== editingHeadingId || item.kind !== 'heading') return item;
      if (item.builtIn) {
        if (descriptor?.title === text) {
          const withoutOverride = { ...item };
          delete withoutOverride.textOverride;
          return withoutOverride;
        }
        return { ...item, textOverride: text };
      }
      return { ...item, text };
    }));
    setEditingHeadingId(null);
    setHeadingDraft('');
    setStatusMessage(null);
  }

  function cancelHeadingEdit() {
    if (editingHeadingId) {
      const editingItem = layoutItems.find((item) => item.id === editingHeadingId);
      if (editingItem && isHeadingItem(editingItem) && !editingItem.builtIn && !editingItem.text) {
        setLayoutItems((currentItems) => currentItems.filter((item) => item.id !== editingHeadingId));
      }
    }
    setEditingHeadingId(null);
    setHeadingDraft('');
    setStatusMessage(null);
  }

  function addCustomHeading() {
    if (pendingAction !== null || editingHeadingId !== null) return;
    const item: DashboardViewLayoutItem = {
      kind: 'heading',
      id: createCustomHeadingId(),
      builtIn: false,
      text: '',
      hidden: false,
    };
    setLayoutItems((currentItems) => [...currentItems, item]);
    setEditingHeadingId(item.id);
    setHeadingDraft('');
    setStatusMessage(null);
  }

  function removeCustomHeading(itemId: LayoutItemId) {
    if (pendingAction !== null) return;
    setLayoutItems((currentItems) => currentItems.filter((item) => item.id !== itemId));
    if (editingHeadingId === itemId) {
      setEditingHeadingId(null);
      setHeadingDraft('');
    }
    setStatusMessage(null);
  }

  async function saveLayout() {
    if (pendingAction !== null || !isDirty || editingHeadingId !== null) return;
    setPendingAction('save');
    setStatusMessage(null);

    const moduleItems = layoutItems.filter((item): item is Extract<DashboardViewLayoutItem, { kind: 'module' }> => item.kind === 'module');

    try {
      const result = await saveDashboardViewPreferenceAction({
        locale,
        farmId,
        viewId,
        moduleOrder: moduleItems.map((item) => item.id),
        hiddenModules: moduleItems.filter((item) => item.hidden).map((item) => item.id),
        layoutItems,
      });

      if (!result.ok) {
        setStatusMessage(labels.error);
        return;
      }

      setLayoutItems(result.preferences.layoutItems.map((item) => ({ ...item })));
      setBaseline(result.preferences.layoutItems.map((item) => ({ ...item })));
      setStatusMessage(labels.saved);
      setIsEditing(false);
      clearEditViewQuery();
    } finally {
      setPendingAction(null);
    }
  }

  async function restoreLayout() {
    if (pendingAction !== null) return;
    setPendingAction('restore');
    setStatusMessage(null);

    try {
      const result = await resetDashboardViewPreferenceAction({ locale, farmId, viewId });

      if (!result.ok) {
        setStatusMessage(labels.error);
        return;
      }

      setLayoutItems(result.preferences.layoutItems.map((item) => ({ ...item })));
      setBaseline(result.preferences.layoutItems.map((item) => ({ ...item })));
      setStatusMessage(labels.restored);
    } finally {
      setPendingAction(null);
    }
  }

  const renderedItems = layoutItems.filter((item) => {
    if (isEditing) return true;
    if (item.hidden) return false;
    return item.kind === 'module' ? moduleMap.has(item.id) : item.builtIn ? headingMap.has(item.id) : true;
  });

  function renderHeadingVisual(item: HeadingLayoutItem) {
    const descriptor = item.builtIn ? headingMap.get(item.id) : undefined;
    const title = getHeadingTitle(item, descriptor, labels);

    return (
      <div className="min-w-0 px-2 py-1">
        {descriptor?.eyebrow ? (
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">
            {descriptor.eyebrow}
          </p>
        ) : null}
        <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground md:text-2xl">
          {title}
        </h2>
        {descriptor?.description ? (
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            {descriptor.description}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div
      data-dashboard-view-editor
      data-dashboard-view-id={viewId}
      aria-busy={pendingAction !== null}
      className="min-w-0"
    >
      {isEditing ? (
        <div className="mb-5 flex min-w-0 flex-col gap-3 rounded-2xl border border-border/70 bg-card/50 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">{labels.editing}</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{labels.description}</p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
            <div className="grid w-full grid-cols-3 items-stretch gap-2 sm:flex sm:w-auto sm:items-center sm:justify-end">
              <button
                type="button"
                onClick={cancelEditing}
                disabled={pendingAction !== null}
                className="gandeo-touch-target inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full border border-border bg-card px-1.5 py-2 text-[11px] font-semibold leading-tight text-muted-foreground transition hover:border-primary/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none sm:gap-2 sm:px-3 sm:text-sm"
              >
                <X className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                {labels.cancel}
              </button>
              <button
                type="button"
                onClick={restoreLayout}
                disabled={pendingAction !== null}
                className="gandeo-touch-target inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full border border-border bg-card px-1.5 py-2 text-[11px] font-semibold leading-tight text-muted-foreground transition hover:border-primary/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none sm:gap-2 sm:px-3 sm:text-sm"
              >
                {pendingAction === 'restore' ? <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin sm:h-4 sm:w-4" data-action-pending-indicator="inline" aria-hidden="true" /> : <RotateCcw className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />}
                <span className="sm:hidden">{pendingAction === 'restore' ? labels.restoringCompact : labels.restoreCompact}</span>
                <span className="hidden sm:inline">{pendingAction === 'restore' ? labels.restoring : labels.restore}</span>
              </button>
              <button
                type="button"
                onClick={saveLayout}
                disabled={pendingAction !== null || !isDirty || editingHeadingId !== null}
                aria-busy={pendingAction === 'save'}
                className="gandeo-touch-target inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full bg-primary px-1.5 py-2 text-[11px] font-semibold leading-tight text-primary-foreground transition hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none sm:gap-2 sm:px-3 sm:text-sm"
              >
                {pendingAction === 'save' ? <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin sm:h-4 sm:w-4" data-action-pending-indicator="inline" aria-hidden="true" /> : <Save className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />}
                <span className="sm:hidden">{pendingAction === 'save' ? labels.savingCompact : labels.saveCompact}</span>
                <span className="hidden sm:inline">{pendingAction === 'save' ? labels.saving : labels.save}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={addCustomHeading}
              disabled={pendingAction !== null || editingHeadingId !== null}
              className="gandeo-touch-target inline-flex w-full items-center justify-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-2 text-sm font-semibold text-primary transition hover:border-primary hover:bg-primary/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {labels.addHeading}
            </button>
          </div>
        </div>
      ) : null}

      {statusMessage ? (
        <p role="status" className="mb-5 rounded-2xl border border-border bg-muted/40 px-4 py-3 text-sm font-medium text-muted-foreground">
          {statusMessage}
        </p>
      ) : null}

      <AnimatePresence initial={false}>
        <div className={`grid min-w-0 items-stretch ${gridClassName}`} data-dashboard-view-grid>
          {renderedItems.map((item) => {
            const isHidden = item.hidden;
            const isDragged = draggedItemId === item.id;
            const isDropTarget = dragOverItemId === item.id && !isDragged;
            const moduleDescriptor = item.kind === 'module' ? moduleMap.get(item.id) : undefined;
            const heading = isHeadingItem(item) ? item : undefined;
            const headingDescriptor = heading?.builtIn ? headingMap.get(heading.id) : undefined;
            const itemName = moduleDescriptor?.name
              ?? (heading ? getHeadingTitle(heading, headingDescriptor, labels) : item.id);

            if (!moduleDescriptor && !heading) return null;

            return (
              <motion.div
                key={item.id}
                layout="position"
                data-dashboard-view-item
                id={moduleDescriptor ? `dashboard-${viewId}-${moduleDescriptor.id}` : undefined}
                {...(moduleDescriptor ? { 'data-dashboard-view-module': true, 'data-module-id': moduleDescriptor.id } : { 'data-dashboard-view-heading': true })}
                data-layout-item-id={item.id}
                animate={{
                  scale: isDragged ? 1.02 : 1,
                  y: isDragged ? -6 : 0,
                  rotate: isDragged ? 0.4 : 0,
                  boxShadow: isDragged ? '0 24px 50px -24px rgb(0 0 0 / 0.55)' : '0 0 0 rgb(0 0 0 / 0)',
                }}
                transition={{
                  layout: reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 28, mass: 0.8 },
                  default: reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 30, mass: 0.6 },
                }}
                style={{
                  zIndex: isDragged ? 10 : undefined,
                  willChange: isDragged ? 'transform' : undefined,
                }}
                className={`group min-w-0 ${heading ? 'self-start' : 'flex h-full flex-col'} ${moduleDescriptor ? 'scroll-mt-24' : ''} ${isHidden ? 'rounded-3xl border border-dashed border-border bg-muted/20 p-4' : isEditing ? 'rounded-3xl border border-border bg-card/70 p-3 shadow-sm' : ''} ${isDropTarget ? 'ring-2 ring-primary/50' : ''} ${isDragged ? 'border-primary/60 shadow-xl shadow-primary/10' : ''} ${moduleDescriptor?.className ?? headingDescriptor?.className ?? ''}`}
              >
                {isEditing ? (
                  <div className="mb-3 flex min-w-0 flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {heading ? (
                        <p className="truncate text-sm font-semibold text-foreground">{labels.headingLabel}</p>
                      ) : (
                        <p className="truncate text-sm font-semibold text-foreground">{moduleDescriptor?.name}</p>
                      )}
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">{isHidden ? labels.hidden : labels.visible}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                      <button
                        type="button"
                        aria-pressed={!isHidden}
                        aria-label={`${isHidden ? labels.show : labels.hide} ${itemName}`}
                        onClick={() => toggleLayoutItem(item.id)}
                        disabled={pendingAction !== null}
                        className="gandeo-touch-target grid h-10 w-10 place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-primary/40 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {isHidden ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                      </button>
                      {heading && headingDescriptor?.editable !== false ? (
                        <button
                          type="button"
                          aria-label={`${labels.editHeading} ${itemName}`}
                          onClick={() => startHeadingEdit(heading)}
                          disabled={pendingAction !== null || editingHeadingId !== null}
                          className="gandeo-touch-target grid h-10 w-10 place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-primary/40 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : null}
                      {heading && !heading.builtIn ? (
                        <button
                          type="button"
                          aria-label={`${labels.deleteHeading} ${itemName}`}
                          onClick={() => removeCustomHeading(item.id)}
                          disabled={pendingAction !== null}
                          className="gandeo-touch-target grid h-10 w-10 place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-danger/50 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        aria-label={`${labels.drag} ${itemName}`}
                        aria-pressed={isDragged}
                        onPointerDown={(event) => handleDragPointerDown(event, item.id)}
                        onPointerMove={handleDragPointerMove}
                        onPointerUp={finishDrag}
                        onPointerCancel={finishDrag}
                        onLostPointerCapture={finishDrag}
                        onKeyDown={(event) => handleItemKeyDown(event, item.id)}
                        disabled={pendingAction !== null}
                        className="gandeo-touch-target grid h-10 w-10 shrink-0 touch-none cursor-grab place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-primary/40 hover:text-foreground active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <GripVertical className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`${labels.moveUp} ${itemName}`}
                        onClick={() => moveByKeyboard(item.id, layoutItems.findIndex((candidate) => candidate.id === item.id) - 1)}
                        disabled={pendingAction !== null || layoutItems.findIndex((candidate) => candidate.id === item.id) <= 0}
                        className="hidden h-9 w-9 place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-primary/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40 sm:grid"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`${labels.moveDown} ${itemName}`}
                        onClick={() => moveByKeyboard(item.id, layoutItems.findIndex((candidate) => candidate.id === item.id) + 1)}
                        disabled={pendingAction !== null || layoutItems.findIndex((candidate) => candidate.id === item.id) >= layoutItems.length - 1}
                        className="hidden h-9 w-9 place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-primary/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40 sm:grid"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`${labels.moveToStart} ${itemName}`}
                        onClick={() => moveByKeyboard(item.id, 0)}
                        disabled={pendingAction !== null || layoutItems.findIndex((candidate) => candidate.id === item.id) <= 0}
                        className="hidden h-9 w-9 place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-primary/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40 xl:grid"
                      >
                        <ChevronsUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`${labels.moveToEnd} ${itemName}`}
                        onClick={() => moveByKeyboard(item.id, layoutItems.length - 1)}
                        disabled={pendingAction !== null || layoutItems.findIndex((candidate) => candidate.id === item.id) >= layoutItems.length - 1}
                        className="hidden h-9 w-9 place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-primary/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40 xl:grid"
                      >
                        <ChevronsDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : null}

                {heading ? (
                  isEditing && editingHeadingId === heading.id ? (
                    <div className="flex min-w-0 items-center gap-2 rounded-2xl border border-primary/40 bg-card/70 p-2">
                      <input
                        ref={headingInputRef}
                        value={headingDraft}
                        maxLength={80}
                        onChange={(event) => updateHeadingText(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            commitHeadingEdit();
                          } else if (event.key === 'Escape') {
                            event.preventDefault();
                            cancelHeadingEdit();
                          }
                        }}
                        aria-label={labels.editHeading}
                        placeholder={labels.headingPlaceholder}
                        className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none ring-primary/30 placeholder:text-muted-foreground focus:ring-2"
                      />
                      <button
                        type="button"
                        onClick={commitHeadingEdit}
                        aria-label={labels.confirmHeading}
                        className="gandeo-touch-target grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={cancelHeadingEdit}
                        aria-label={labels.cancelHeading}
                        className="gandeo-touch-target grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : isHidden && isEditing ? (
                    <div data-dashboard-view-hidden-preview className="relative min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-background/30">
                      <div inert aria-hidden="true" className="pointer-events-none min-w-0 opacity-[0.32] grayscale saturate-50">
                        {renderHeadingVisual(heading)}
                      </div>
                      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-background/25" />
                      <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/90 px-3 py-1.5 text-xs font-semibold text-muted-foreground shadow-sm backdrop-blur">
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          {labels.hidden}
                        </span>
                        <button type="button" onClick={() => toggleLayoutItem(heading.id)} disabled={pendingAction !== null} className="gandeo-touch-target inline-flex items-center gap-2 rounded-full bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50">
                          <Eye className="h-4 w-4" aria-hidden="true" />
                          {labels.show}
                        </button>
                      </div>
                    </div>
                  ) : (
                    renderHeadingVisual(heading)
                  )
                ) : isHidden && isEditing ? (
                  <div data-dashboard-view-hidden-preview className="relative min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-background/30">
                    <div inert aria-hidden="true" className="pointer-events-none min-w-0 opacity-[0.32] grayscale saturate-50">
                      {moduleDescriptor?.content}
                    </div>
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-background/25" />
                    <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/90 px-3 py-1.5 text-xs font-semibold text-muted-foreground shadow-sm backdrop-blur">
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        {labels.hidden}
                      </span>
                      <button type="button" onClick={() => toggleLayoutItem(item.id)} disabled={pendingAction !== null} className="gandeo-touch-target inline-flex items-center gap-2 rounded-full bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50">
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        {labels.show}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="min-h-0 min-w-0 flex-1">{moduleDescriptor?.content}</div>
                )}
              </motion.div>
            );
          })}
        </div>
      </AnimatePresence>
    </div>
  );
}
