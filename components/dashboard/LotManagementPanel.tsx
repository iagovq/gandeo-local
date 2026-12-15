'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Archive, ChevronDown, Eye, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { deleteLotAction, updateLotAction } from '@/app/dashboard/actions';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type { ActiveLotMembership, Lot } from '@/lib/domain/lots/lot.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type AnimalLabels = Messages['dashboard']['animals'];

type LotManagementPanelProps = {
  locale: Locale;
  farmId: string;
  lots: Lot[];
  animals: Animal[];
  activeLotMemberships: ActiveLotMembership[];
  labels: AnimalLabels;
  canEditFarmData: boolean;
  canDeleteFarmData: boolean;
};

function lotAnimalCount(lot: Lot, memberships: ActiveLotMembership[]) {
  return lot.activeAnimalCount ?? memberships.filter((membership) => membership.lotId === lot.id).length;
}

export function LotManagementPanel({
  locale,
  farmId,
  lots,
  animals,
  activeLotMemberships,
  labels,
  canEditFarmData,
  canDeleteFarmData,
}: LotManagementPanelProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [editingLot, setEditingLot] = useState<Lot | null>(null);
  const [listLot, setListLot] = useState<Lot | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ type: 'archive' | 'delete'; lot: Lot } | null>(null);
  const reduceMotion = useReducedMotion();

  const activeLots = useMemo(() => lots.filter((lot) => lot.status === 'active'), [lots]);
  const archivedLots = useMemo(() => lots.filter((lot) => lot.status !== 'active'), [lots]);
  const animalsById = useMemo(() => new Map(animals.map((animal) => [animal.id, animal])), [animals]);

  const getLotAnimals = (lotId: string) => activeLotMemberships
    .filter((membership) => membership.lotId === lotId)
    .map((membership) => animalsById.get(membership.animalId))
    .filter((animal): animal is Animal => Boolean(animal));

  const renderLot = (lot: Lot, index: number) => {
    const isActive = lot.status === 'active';
    const count = lotAnimalCount(lot, activeLotMemberships);

    return (
      <motion.article
        key={lot.id}
        className={`group min-w-0 rounded-2xl border bg-card p-4 shadow-sm transition ${
          isActive ? 'border-border hover:border-primary/50 hover:shadow-md' : 'border-dashed border-border/80 opacity-80'
        }`}
        initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={reduceMotion ? { duration: 0 } : { duration: 0.32, delay: Math.min(index * 0.045, 0.18), ease: 'easeOut' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h4 className="gandeo-copy-safe break-words text-base font-semibold text-foreground">{lot.name}</h4>
              <span className="shrink-0 rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">
                {count}
              </span>
            </div>
            <p className="gandeo-copy-safe mt-1 text-sm text-muted-foreground">{labels.lots.purposeLabels[lot.purpose]}</p>
            {lot.description ? <p className="gandeo-copy-safe mt-2 line-clamp-2 text-sm text-muted-foreground">{lot.description}</p> : null}
          </div>
          <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold uppercase tracking-wide ${
            isActive ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
          }`}>
            {isActive ? labels.lots.active : labels.lots.archived}
          </span>
        </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap min-w-0">
          <button
            type="button"
            onClick={() => setListLot(lot)}
                className="inline-flex min-h-10 w-full min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-border px-2 py-2 text-xs font-semibold text-primary transition hover:bg-muted sm:w-auto sm:gap-2 sm:px-3 sm:text-sm min-h-11"
          >
            <Eye size={16} aria-hidden="true" />
            {labels.lots.openAnimals}
          </button>
          {canEditFarmData ? (
            <>
              <button
                type="button"
                onClick={() => setEditingLot(lot)}
                    className="inline-flex min-h-10 w-full min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-border px-2 py-2 text-xs font-semibold text-foreground transition hover:bg-muted sm:w-auto sm:gap-2 sm:px-3 sm:text-sm min-h-11"
              >
                <Pencil size={16} aria-hidden="true" />
                {labels.lots.edit}
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction({ type: 'archive', lot })}
                    className="inline-flex min-h-10 w-full min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-border px-2 py-2 text-xs font-semibold text-muted-foreground transition hover:bg-muted sm:w-auto sm:gap-2 sm:px-3 sm:text-sm min-h-11"
              >
                {isActive ? <Archive size={16} aria-hidden="true" /> : <RotateCcw size={16} aria-hidden="true" />}
                {isActive ? labels.lots.archive : labels.lots.restore}
              </button>
              {canDeleteFarmData ? (
                <button
                  type="button"
                  onClick={() => setConfirmAction({ type: 'delete', lot })}
                      className="inline-flex min-h-10 w-full min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-danger/35 bg-danger-muted px-2 py-2 text-xs font-semibold text-danger transition hover:brightness-95 sm:w-auto sm:gap-2 sm:px-3 sm:text-sm min-h-11"
                >
                  <Trash2 size={16} aria-hidden="true" />
                  {labels.lots.delete}
                </button>
              ) : null}
            </>
          ) : null}
        </div>

      </motion.article>
    );
  };

  const renderConfirmation = () => {
    if (!confirmAction) return null;
    const { lot, type } = confirmAction;
    const isArchiving = type === 'archive' && lot.status === 'active';
    const nextStatus = isArchiving ? 'archived' : 'active';

    return (
      <ModalDialog labelledBy="lot-confirm-title" onClose={() => setConfirmAction(null)} panelClassName="max-w-lg p-6">
        <div className="space-y-4">
          <h3 id="lot-confirm-title" className="text-xl font-bold text-foreground">
            {type === 'delete' ? labels.lots.delete : isArchiving ? labels.lots.archive : labels.lots.restore}
          </h3>
          <p className="text-sm leading-6 text-muted-foreground">
            {type === 'delete' ? labels.lots.deleteConfirm : labels.lots.archiveConfirm}
          </p>
          {type === 'delete' ? (
            <form action={deleteLotAction} className="flex justify-end gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="farmId" value={farmId} />
              <input type="hidden" name="lotId" value={lot.id} />
              <button type="button" onClick={() => setConfirmAction(null)} className="min-h-11 rounded-xl border border-border px-4 py-2 text-sm font-semibold text-muted-foreground">
                {labels.lots.close}
              </button>
              <button type="submit" className="min-h-11 rounded-xl border border-danger/35 bg-danger-muted px-4 py-2 text-sm font-semibold text-danger transition hover:bg-danger/15 focus:outline-none focus:ring-2 focus:ring-danger/35">
                {labels.lots.delete}
              </button>
            </form>
          ) : (
            <form action={updateLotAction} className="flex justify-end gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="farmId" value={farmId} />
              <input type="hidden" name="lotId" value={lot.id} />
              <input type="hidden" name="name" value={lot.name} />
              <input type="hidden" name="purpose" value={lot.purpose} />
              <input type="hidden" name="description" value={lot.description ?? ''} />
              <input type="hidden" name="status" value={nextStatus} />
              <button type="button" onClick={() => setConfirmAction(null)} className="min-h-11 rounded-xl border border-border px-4 py-2 text-sm font-semibold text-muted-foreground">
                {labels.lots.close}
              </button>
              <button type="submit" className="min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
                {isArchiving ? labels.lots.archive : labels.lots.restore}
              </button>
            </form>
          )}
        </div>
      </ModalDialog>
    );
  };

  return (
    <section data-liquid-surface className="liquid-surface mt-6 mb-8 rounded-3xl p-4 sm:mt-8 sm:mb-10 sm:p-6" aria-labelledby="lot-management-title">
      <div className="w-full">
        <button
          type="button"
          data-lot-management-toggle
          aria-expanded={isExpanded}
          aria-controls="lot-management-content"
          onClick={() => setIsExpanded((expanded) => !expanded)}
          className="group flex w-full min-w-0 flex-col items-stretch gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-card/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:flex-row sm:items-start sm:justify-between"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-primary">
              <Archive size={20} aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-[0.18em]">{labels.lots.managementTitle}</span>
            </span>
            <span id="lot-management-title" role="heading" aria-level={3} className="mt-2 block text-2xl font-bold text-foreground">
              {labels.lots.listTitle}
            </span>
            <span className="mt-1 block max-w-2xl line-clamp-2 text-sm leading-6 text-muted-foreground sm:line-clamp-none">{labels.lots.managementText}</span>
          </span>
          <span className="flex w-full shrink-0 items-center justify-between gap-2 sm:w-auto">
            <span className="min-w-0 flex-1 rounded-full bg-card px-3 py-2 text-center text-sm font-semibold text-primary shadow-sm sm:flex-none">
              {activeLots.length} {labels.lots.active.toLowerCase()} · {archivedLots.length} {labels.lots.archived.toLowerCase()}
            </span>
            <motion.span
              animate={{ rotate: isExpanded ? 180 : 0 }}
              transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 26 }}
              aria-hidden="true"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-primary shadow-sm transition-colors group-hover:border-primary/50"
            >
              <ChevronDown className="gandeo-motion-chevron" size={19} />
            </motion.span>
          </span>
        </button>
      </div>

      <AnimatePresence initial={false}>
        {isExpanded ? (
          <motion.div
            key="lot-management-content"
            id="lot-management-content"
            data-lot-management-content
            className="gandeo-motion-accordion overflow-hidden"
            data-open="true"
            style={{ height: isExpanded ? 'auto' : 0 }}
            initial={reduceMotion ? { height: 'auto', opacity: 1 } : { height: 0, opacity: 0 }}
            animate={{ height: isExpanded ? 'auto' : 0, opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={reduceMotion ? { duration: 0 } : {
              height: { type: 'spring', stiffness: 360, damping: 32, mass: 0.85 },
              opacity: { duration: 0.22, ease: 'easeOut' },
            }}
          >
            <div className="pt-6">
              {lots.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">{labels.lots.noLots}</p>
              ) : (
                    <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {activeLots.map(renderLot)}
                  {archivedLots.map((lot, index) => renderLot(lot, activeLots.length + index))}
                </div>
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {editingLot ? (
        <ModalDialog labelledBy="lot-edit-title" onClose={() => setEditingLot(null)} panelClassName="max-w-lg p-6">
          <h3 id="lot-edit-title" className="mb-5 text-xl font-bold text-foreground">{labels.lots.editTitle}</h3>
          <form action={updateLotAction} className="space-y-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="farmId" value={farmId} />
            <input type="hidden" name="lotId" value={editingLot.id} />
            <input type="hidden" name="status" value={editingLot.status} />
            <label className="block text-sm font-semibold text-foreground">
              {labels.lots.name}
              <input name="name" defaultValue={editingLot.name} required className="mt-2 min-h-11 w-full rounded-xl border border-border bg-card px-3 text-sm outline-none focus:border-primary" />
            </label>
            <label className="block text-sm font-semibold text-foreground">
              {labels.lots.purpose}
              <SearchableSelect
                name="purpose"
                defaultValue={editingLot.purpose}
                placeholder={labels.lots.purpose}
              >
                <option value="fattening">{labels.lots.purposeLabels.fattening}</option>
                <option value="breeding">{labels.lots.purposeLabels.breeding}</option>
                <option value="sales">{labels.lots.purposeLabels.sales}</option>
                <option value="quarantine">{labels.lots.purposeLabels.quarantine}</option>
                <option value="pasture">{labels.lots.purposeLabels.pasture}</option>
                <option value="other">{labels.lots.purposeLabels.other}</option>
              </SearchableSelect>
            </label>
            <label className="block text-sm font-semibold text-foreground">
              {labels.lots.description}
              <textarea name="description" defaultValue={editingLot.description ?? ''} rows={3} className="mt-2 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary" />
            </label>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setEditingLot(null)} className="min-h-11 rounded-xl border border-border px-4 py-2 text-sm font-semibold text-muted-foreground">
                {labels.lots.close}
              </button>
              <button type="submit" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
                <Plus size={16} aria-hidden="true" />
                {labels.lots.saveChanges}
              </button>
            </div>
          </form>
        </ModalDialog>
      ) : null}

      {listLot ? (
        <ModalDialog labelledBy="lot-list-title" onClose={() => setListLot(null)} panelClassName="max-w-lg p-6">
          <h3 id="lot-list-title" className="mb-5 text-xl font-bold text-foreground">{`${labels.lots.listTitle}: ${listLot.name}`}</h3>
          <div className="space-y-3">
            {getLotAnimals(listLot.id).length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">{labels.lots.listEmpty}</p>
            ) : getLotAnimals(listLot.id).map((animal) => (
              <div key={animal.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-muted/40 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">{animal.name || animal.earTag}</p>
                  <p className="text-sm text-muted-foreground">{animal.earTag}</p>
                </div>
                <span className="shrink-0 rounded-full bg-card px-2 py-1 text-xs font-semibold text-primary">{labels.statusLabels[animal.status]}</span>
              </div>
            ))}
            <div className="flex justify-end pt-2">
              <button type="button" onClick={() => setListLot(null)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold text-primary">
                <X size={16} aria-hidden="true" />
                {labels.lots.close}
              </button>
            </div>
          </div>
        </ModalDialog>
      ) : null}

      {renderConfirmation()}
    </section>
  );
}
