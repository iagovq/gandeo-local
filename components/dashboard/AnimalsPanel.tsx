'use client';

import { useDeferredValue, useState, useEffect, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import {
  ClipboardList,
  Eye,
  Mars,
  Pencil,
  Users,
  Venus,
} from 'lucide-react';

import { BulkAnimalActions } from '@/components/dashboard/BulkAnimalActions';
import { CreateAnimalModal } from '@/components/dashboard/CreateAnimalModal';
import { CreateLotModal } from '@/components/dashboard/CreateLotModal';
import { DashboardPagination } from '@/components/dashboard/DashboardPagination';
import { ImportAnimalsModal } from '@/components/dashboard/ImportAnimalsModal';
import { EditAnimalModal } from '@/components/dashboard/EditAnimalModal';
import { LotManagementPanel } from '@/components/dashboard/LotManagementPanel';
import { ModalPortal } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { useFarmAccess } from '@/components/dashboard/FarmAccessContext';
import type { Animal, AnimalDetail, AnimalSummary } from '@/lib/domain/animals/animal.types';
import type { AnimalGenealogy } from '@/lib/domain/animals/genealogy.service';
import type { ActiveLotMembership, Lot } from '@/lib/domain/lots/lot.types';
import type { Locale } from '@/lib/i18n/config';
import { formatShortDate } from '@/lib/i18n/date';
import type { Messages } from '@/lib/i18n/request';

type AnimalsPanelProps = {
  locale: Locale;
  farmId: string;
  animals: Animal[];
  primaryPhotoUrls: Record<string, string>;
  lots: Lot[];
  lotMemberships: ActiveLotMembership[];
  summary: AnimalSummary;
  labels: Messages['dashboard']['animals'];
  message?: string;
  error?: string;
  initialAnimalEdit?: boolean;
  canUseLots?: boolean;
  dairyEnabled?: boolean;
  previewMode?: boolean;
  previewBase?: string;
  previewDetails?: Record<string, AnimalDetail>;
  previewGenealogies?: Record<string, AnimalGenealogy>;
};

type AnimalSortKey = 'earTag' | 'sex' | 'birthDate' | 'breed' | 'status' | 'lot';
type SortDirection = 'asc' | 'desc';

const AnimalDetailModal = dynamic(
  () => import('@/components/dashboard/AnimalDetailModal').then((module) => module.AnimalDetailModal),
  {
    loading: () => (
      <ModalPortal>
        <div className="fixed inset-0 z-[90] grid place-items-center bg-foreground/20 p-4 backdrop-blur-sm">
          <div className="h-[32rem] w-full max-w-5xl animate-pulse rounded-[2rem] border border-border bg-card shadow-2xl">
            <div className="h-28 border-b border-border p-5">
              <div className="h-6 w-56 rounded-full bg-muted" />
            </div>
            <div className="m-5 h-10 rounded-full bg-muted" />
            <div className="m-5 h-56 rounded-2xl bg-muted/70" />
          </div>
        </div>
      </ModalPortal>
    ),
  },
);

function preloadAnimalDetail(farmId: string, animalId: string) {
  void import('@/components/dashboard/AnimalDetailModal')
    .then((module) => module.preloadAnimalDetail(farmId, animalId))
    .catch(() => undefined);
}

const animalDetailPreloadTimers = new Map<string, ReturnType<typeof setTimeout>>();

function scheduleAnimalDetailPreload(farmId: string, animalId: string) {
  const key = `${farmId}:${animalId}`;
  if (animalDetailPreloadTimers.has(key)) return;
  const timer = setTimeout(() => {
    animalDetailPreloadTimers.delete(key);
    preloadAnimalDetail(farmId, animalId);
  }, 120);
  animalDetailPreloadTimers.set(key, timer);
}

function cancelAnimalDetailPreload(farmId: string, animalId: string) {
  const key = `${farmId}:${animalId}`;
  const timer = animalDetailPreloadTimers.get(key);
  if (!timer) return;
  clearTimeout(timer);
  animalDetailPreloadTimers.delete(key);
}

function formatDate(value: string | null, locale: Locale, fallback: string) {
  if (!value) {
    return fallback;
  }

  return formatShortDate(value, locale, { year: true });
}

function getErrorMessage(code: string | undefined, labels: Messages['dashboard']['animals']) {
  if (!code) {
    return null;
  }

  return labels.errors[code as keyof typeof labels.errors] ?? labels.errors.saveError;
}

function getMessage(code: string | undefined, labels: Messages['dashboard']['animals']) {
  if (!code) {
    return null;
  }

  return labels.messages[code as keyof typeof labels.messages] ?? null;
}

function getStatusClass(status: Animal['status']) {
  return {
    active: 'bg-success-muted text-primary',
    sold: 'bg-accent/15 text-primary',
    dead: 'bg-danger-muted text-danger',
    missing: 'bg-warning-muted text-warning',
    archived: 'bg-muted text-muted-foreground',
    exported: 'bg-accent/15 text-primary',
  }[status];
}

function getAnimalSortValue(
  animal: Animal,
  key: AnimalSortKey,
  lotById: Map<string, Lot>,
  lotNamesByAnimalId: Map<string, string>,
) {
  const values: Record<AnimalSortKey, string> = {
    earTag: `${animal.earTag ?? ''} ${animal.name ?? ''}`,
    sex: animal.sex,
    birthDate: animal.birthDate ?? '',
    breed: animal.breed ?? '',
    status: animal.status,
    lot: lotNamesByAnimalId.get(animal.id) || (animal.lotId ? lotById.get(animal.lotId)?.name ?? '' : ''),
  };

  return values[key];
}

function compareAnimalSortValues(a: string, b: string) {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' });
}

export function AnimalsPanel({
  locale,
  farmId,
  animals,
  primaryPhotoUrls,
  lots,
  lotMemberships,
  summary,
  labels,
  message,
  error,
  initialAnimalEdit = false,
  canUseLots = true,
  dairyEnabled = false,
  previewMode = false,
  previewBase,
  previewDetails,
  previewGenealogies,
}: AnimalsPanelProps) {
  const { canEditFarmData, canDeleteFarmData } = useFarmAccess();
  const [selectedAnimal, setSelectedAnimal] = useState<Animal | null>(null);
  const [editingAnimal, setEditingAnimal] = useState<Animal | null>(null);
  const [selectedAnimalIds, setSelectedAnimalIds] = useState<string[]>([]);
  const [bulkMode, setBulkMode] = useState<'treatment' | 'weight' | 'lot' | 'retire' | null>(null);
  const [lotOperation, setLotOperation] = useState<'add' | 'move'>('add');
  const [selectedLotId, setSelectedLotId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'sold' | 'dead' | 'all'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<AnimalSortKey>('earTag');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const animalIdParam = searchParams.get('animalId');
  const animalTabParam = searchParams.get('animalTab');
  const animalEditParam = searchParams.get('animalEdit') === '1';
  const dismissedAnimalIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!animalIdParam) {
      dismissedAnimalIdRef.current = null;
      return;
    }

    if (dismissedAnimalIdRef.current === animalIdParam) {
      return;
    }

    if (animalIdParam) {
      const animal = animals.find((a) => a.id === animalIdParam);
      if (animal && animal.id !== selectedAnimal?.id) {
        setTimeout(() => setSelectedAnimal(animal), 0);
      }
    }
  }, [animalIdParam, animals, selectedAnimal]);

  const selectedAnimalStillActive = selectedAnimal
    ? animals.some((animal) => animal.id === selectedAnimal.id)
    : false;
  const visibleSelectedAnimal = selectedAnimalStillActive
    ? animals.find((animal) => animal.id === selectedAnimal?.id) ?? null
    : null;

  useEffect(() => {
    if (!selectedAnimal || selectedAnimalStillActive) {
      return;
    }

    if (animalIdParam === selectedAnimal.id) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('animalId');
      params.delete('animalTab');
      params.delete('animalEdit');
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }
  }, [animalIdParam, pathname, router, searchParams, selectedAnimal, selectedAnimalStillActive]);

  const handleCloseDetailModal = () => {
    if (animalIdParam) {
      dismissedAnimalIdRef.current = animalIdParam;
    }

    setSelectedAnimal(null);
    if (animalIdParam) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('animalId');
      params.delete('animalTab');
      params.delete('animalEdit');
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }
  };
  
  const errorMessage = getErrorMessage(error, labels);
  const successMessage = getMessage(message, labels);
  const lotById = useMemo(() => new Map(lots.map((lot) => [lot.id, lot])), [lots]);
  const activeLots = useMemo(() => lots.filter((lot) => lot.status === 'active'), [lots]);
  const lotMembershipsByAnimalId = useMemo(() => {
    const grouped = new Map<string, ActiveLotMembership[]>();
    for (const membership of lotMemberships) {
      const current = grouped.get(membership.animalId) ?? [];
      current.push(membership);
      grouped.set(membership.animalId, current);
    }
    return grouped;
  }, [lotMemberships]);
  const lotNamesByAnimalId = useMemo(() => {
    const grouped = new Map<string, string>();
    for (const animal of animals) {
      const memberships = lotMembershipsByAnimalId.get(animal.id) ?? [];
      grouped.set(animal.id, memberships.map((membership) => membership.lotName).join(' · '));
    }
    return grouped;
  }, [animals, lotMembershipsByAnimalId]);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const filteredAnimals = useMemo(() => animals.filter((animal) => {
    if (statusFilter !== 'all' && animal.status !== statusFilter) return false;

    if (deferredSearchQuery) {
      const query = deferredSearchQuery.toLowerCase();
      const earTag = (animal.earTag || '').toLowerCase();
      const name = (animal.name || '').toLowerCase();
      if (!earTag.includes(query) && !name.includes(query)) return false;
    }

    return true;
  }), [animals, deferredSearchQuery, statusFilter]);
  const sortedAnimals = useMemo(() => {
    return [...filteredAnimals].sort((a, b) => {
      const result = compareAnimalSortValues(
        getAnimalSortValue(a, sortKey, lotById, lotNamesByAnimalId),
        getAnimalSortValue(b, sortKey, lotById, lotNamesByAnimalId),
      );
      return sortDirection === 'asc' ? result : -result;
    });
  }, [filteredAnimals, lotById, lotNamesByAnimalId, sortDirection, sortKey]);
  
  const totalPages = Math.max(1, Math.ceil(sortedAnimals.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const recentAnimals = sortedAnimals.slice(startIndex, startIndex + pageSize);
  function toggleSort(nextKey: AnimalSortKey) {
    setCurrentPage(1);
    if (sortKey === nextKey) {
      setSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }

    setSortKey(nextKey);
    setSortDirection(nextKey === 'birthDate' ? 'desc' : 'asc');
  }

  function toggleAnimalSelection(animalId: string) {
    setSelectedAnimalIds((current) =>
      current.includes(animalId)
        ? current.filter((id) => id !== animalId)
        : [...current, animalId],
    );
  }

  function selectCurrentPage() {
    setSelectedAnimalIds((current) => Array.from(new Set([...current, ...recentAnimals.map((animal) => animal.id)])));
  }

  return (
    <div className="gandeo-copy-safe w-full space-y-7">
      <section id="animals" data-animal-summary className="scroll-mt-24 overflow-hidden rounded-[2rem] border border-border bg-card shadow-sm">
        <div className="flex flex-col gap-5 px-5 py-6 sm:px-7 sm:py-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/15 sm:h-14 sm:w-14">
              <ClipboardList className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary/80">{labels.eyebrow}</p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground md:text-3xl">{labels.title}</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{labels.description}</p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-px border-t border-border bg-border/70">
          <SummaryPill value={summary.active} label={labels.active} tone="active" />
          <SummaryPill value={summary.female} label={labels.females} tone="female" />
          <SummaryPill value={summary.male} label={labels.males} tone="male" />
        </div>
      </section>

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

      {canEditFarmData ? (
        <section data-animal-actions className="flex justify-center" aria-labelledby="animal-actions-title">
          <h2 id="animal-actions-title" className="sr-only">{labels.actions}</h2>
          <div className={`grid w-full max-w-5xl min-w-0 gap-4 ${canUseLots ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
            <CreateAnimalModal locale={locale} farmId={farmId} labels={labels} lots={activeLots} canUseLots={canUseLots} variant="action" />
            {canUseLots ? <CreateLotModal locale={locale} farmId={farmId} animals={animals} labels={labels} variant="action" /> : null}
            <ImportAnimalsModal locale={locale} farmId={farmId} labels={labels} variant="action" />
          </div>
        </section>
      ) : null}

      {canUseLots ? (
        <LotManagementPanel
          locale={locale}
          farmId={farmId}
          lots={lots}
          animals={animals}
          activeLotMemberships={lotMemberships}
          labels={labels}
          canEditFarmData={canEditFarmData}
          canDeleteFarmData={canDeleteFarmData}
        />
      ) : null}

      <section
        id="animal-census"
        data-animal-census
        className="gandeo-surface scroll-mt-24 rounded-[2rem] border border-border bg-card p-4 shadow-sm md:p-6"
        aria-labelledby="animal-census-title"
      >
        <div className="mb-5 flex flex-col gap-1 px-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{labels.eyebrow}</p>
            <h2 id="animal-census-title" className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">{labels.tableTitle}</h2>
          </div>
          <p className="text-sm text-muted-foreground">{labels.description}</p>
        </div>

        <div className="gandeo-control-surface mb-4 grid min-w-0 gap-2 rounded-2xl border border-border bg-background p-2 md:flex md:items-center md:justify-between md:p-3">
        <div className="grid min-w-0 grid-cols-4 gap-1 sm:flex sm:flex-wrap sm:gap-2">
          {(['active', 'sold', 'dead', 'all'] as const).map((filter) => (
            <button
              key={filter}
              type="button"
              aria-pressed={statusFilter === filter}
              onClick={() => {
                setStatusFilter(filter);
                setCurrentPage(1);
              }}
              className={`h-9 min-w-0 rounded-full border px-2 text-[11px] font-semibold transition sm:h-10 sm:px-4 sm:text-sm ${
                statusFilter === filter
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-primary hover:bg-muted'
              }`}
            >
              {labels.filters[filter]}
            </button>
          ))}
        </div>
        <div className="grid min-w-0 gap-2 md:ml-auto md:flex md:items-center">
          {canEditFarmData ? (
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 md:flex">
              <button type="button" onClick={selectCurrentPage} className="min-h-9 min-w-0 rounded-full border border-primary/30 bg-primary/10 px-2 text-[11px] font-semibold text-primary hover:bg-primary/15 sm:min-h-9 sm:px-3 sm:text-xs">
                {labels.bulk.selectPage}
              </button>
              <button type="button" onClick={() => setSelectedAnimalIds([])} disabled={selectedAnimalIds.length === 0} className="min-h-9 min-w-0 rounded-full border border-border px-2 text-xs font-semibold text-primary disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10 sm:px-4 sm:text-sm">
                {labels.bulk.clearSelected}
              </button>
              {selectedAnimalIds.length > 0 ? <span className="rounded-full bg-primary px-2.5 py-1.5 text-center text-xs font-bold text-primary-foreground">{selectedAnimalIds.length}</span> : <span aria-hidden="true" />}
            </div>
          ) : null}
          <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 sm:flex">
            <p className="whitespace-nowrap rounded-full bg-muted px-2.5 py-1.5 text-right text-xs font-medium text-muted-foreground sm:bg-transparent sm:px-0 sm:py-0 sm:text-sm">
              {filteredAnimals.length} {statusFilter === 'all' ? labels.filters.all.toLowerCase() : labels.filters[statusFilter].toLowerCase()}
            </p>
            <div className="relative min-w-0 sm:w-64 sm:shrink-0">
              <svg
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                aria-label={labels.searchPlaceholder}
                placeholder={labels.searchPlaceholder}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 w-full rounded-full border border-border bg-background pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary sm:h-10 sm:pr-4"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5">
        {recentAnimals.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-background p-6 text-center">
            <p className="text-sm font-semibold text-foreground">{labels.emptyTitle}</p>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{labels.emptyText}</p>
          </div>
        ) : (
          <>
          <div className="space-y-2 md:hidden">
            <div key={`animals-mobile-page-${safeCurrentPage}`} className="gandeo-pagination-page space-y-2">
              {recentAnimals.map((animal) => (
              <article
                key={animal.id}
                onPointerEnter={() => { if (!previewMode) scheduleAnimalDetailPreload(farmId, animal.id); }}
                onPointerLeave={() => cancelAnimalDetailPreload(farmId, animal.id)}
                onFocus={() => { if (!previewMode) preloadAnimalDetail(farmId, animal.id); }}
                onTouchStart={() => { if (!previewMode) preloadAnimalDetail(farmId, animal.id); }}
                className="gandeo-surface rounded-[1.35rem] border border-border bg-background p-3.5 transition-colors hover:border-primary/40"
                onClick={() => setSelectedAnimal(animal)}
              >
                <div className="flex min-w-0 items-start gap-3">
                  {canEditFarmData ? <input
                    type="checkbox"
                    checked={selectedAnimalIds.includes(animal.id)}
                    onChange={() => toggleAnimalSelection(animal.id)}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={labels.bulk.select}
                    className="mt-2 h-4 w-4 shrink-0 rounded border-border accent-[var(--primary)]"
                  /> : null}
                  <AnimalAvatar animal={animal} labels={labels} primaryPhotoUrl={primaryPhotoUrls[animal.id]} compact />
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="gandeo-label-safe text-sm font-bold leading-5 text-foreground">{animal.earTag ?? labels.pendingEarTag}</h3>
                        {!animal.earTag ? <span className="mt-1 inline-flex rounded-full border border-warning/30 bg-warning-muted px-2 py-0.5 text-[10px] font-semibold text-warning">{labels.pendingEarTag}</span> : null}
                        {animal.name ? <p className="truncate text-xs text-muted-foreground">{animal.name}</p> : null}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <AnimalStatusBadge animal={animal} labels={labels} />
                        <AnimalIxpStatusBadge animal={animal} labels={labels} />
                      </div>
                    </div>
                  </div>
                </div>
                <dl className="mt-3 grid auto-rows-fr grid-cols-2 gap-2 text-xs">
                  <AnimalMeta label={labels.sex} value={labels.sexLabels[animal.sex]} />
                  <AnimalMeta label={labels.birthDate} value={formatDate(animal.birthDate, locale, labels.noDate)} />
                  <AnimalMeta label={labels.breed} value={animal.breed || '-'} />
                  <AnimalMeta label={labels.lot} value={lotNamesByAnimalId.get(animal.id) || (animal.lotId ? lotById.get(animal.lotId)?.name ?? '-' : '-')} />
                </dl>
                {animal.notes ? <p className="mt-2 line-clamp-1 text-xs leading-4 text-muted-foreground">{animal.notes}</p> : null}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedAnimal(animal);
                    }}
                    className="inline-flex h-10 w-full min-w-0 items-center justify-center gap-1 rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground transition hover:opacity-90 min-h-11"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="whitespace-nowrap">{labels.detail.open}</span>
                  </button>
                  {canEditFarmData ? <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingAnimal(animal);
                    }}
                    className="inline-flex h-10 w-full min-w-0 items-center justify-center gap-1 rounded-full bg-muted px-2 text-xs font-semibold text-foreground transition hover:bg-accent/15 hover:text-primary min-h-11"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="whitespace-nowrap">{labels.edit}</span>
                  </button> : null}
                </div>
              </article>
              ))}
            </div>
          </div>

          <div className="gandeo-table-shell hidden overflow-x-auto rounded-2xl border border-border md:block lg:overflow-visible" data-animal-table>
            <table className="w-full min-w-[980px] text-left text-sm lg:min-w-full">
              <thead className="gandeo-table-sticky-head bg-muted text-xs uppercase text-muted-foreground shadow-[0_1px_0_var(--border)]">
                <tr>
                  {canEditFarmData ? <th className="w-11 bg-muted px-2 py-3 text-center font-medium"><span className="sr-only">{labels.bulk.select}</span></th> : null}
                  <th className="bg-muted px-4 py-3 font-medium">
                    <AnimalSortButton label={labels.earTag} column="earTag" sortKey={sortKey} sortDirection={sortDirection} onSort={toggleSort} />
                  </th>
                  <th className="bg-muted px-4 py-3 font-medium">
                    <AnimalSortButton label={labels.sex} column="sex" sortKey={sortKey} sortDirection={sortDirection} onSort={toggleSort} />
                  </th>
                  <th className="bg-muted px-4 py-3 font-medium">
                    <AnimalSortButton label={labels.birthDate} column="birthDate" sortKey={sortKey} sortDirection={sortDirection} onSort={toggleSort} />
                  </th>
                  <th className="bg-muted px-4 py-3 font-medium">
                    <AnimalSortButton label={labels.breed} column="breed" sortKey={sortKey} sortDirection={sortDirection} onSort={toggleSort} />
                  </th>
                  <th className="bg-muted px-4 py-3 font-medium">
                    <AnimalSortButton label={labels.status} column="status" sortKey={sortKey} sortDirection={sortDirection} onSort={toggleSort} />
                  </th>
                  <th className="bg-muted px-4 py-3 font-medium">
                    <AnimalSortButton label={labels.lot} column="lot" sortKey={sortKey} sortDirection={sortDirection} onSort={toggleSort} />
                  </th>
                  <th className="bg-muted px-4 py-3 font-medium">{labels.detail.open}</th>
                  {canEditFarmData ? <th className="bg-muted px-4 py-3 font-medium">{labels.actions}</th> : null}
                </tr>
              </thead>
              <tbody key={`animals-desktop-page-${safeCurrentPage}`} className="gandeo-pagination-page divide-y divide-border">
                {recentAnimals.map((animal) => (
                  <tr
                    key={animal.id}
                    onPointerEnter={() => { if (!previewMode) scheduleAnimalDetailPreload(farmId, animal.id); }}
                    onPointerLeave={() => cancelAnimalDetailPreload(farmId, animal.id)}
                    onFocus={() => { if (!previewMode) preloadAnimalDetail(farmId, animal.id); }}
                    onTouchStart={() => { if (!previewMode) preloadAnimalDetail(farmId, animal.id); }}
                    className="gandeo-motion-table-row align-middle transition-colors hover:bg-muted/50"
                    onClick={() => setSelectedAnimal(animal)}
                  >
                    {canEditFarmData ? <td className="w-11 px-2 py-4 text-center">
                      <input
                        type="checkbox"
                        checked={selectedAnimalIds.includes(animal.id)}
                        onChange={() => toggleAnimalSelection(animal.id)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={labels.bulk.select}
                        className="h-4 w-4 rounded border-border accent-[var(--primary)]"
                      />
                    </td> : null}
                    <td className="px-4 py-4 font-semibold text-foreground">
                      <div className="flex items-center gap-3">
                        <AnimalAvatar animal={animal} labels={labels} primaryPhotoUrl={primaryPhotoUrls[animal.id]} />
                        <div className="min-w-0">
                          <span className="gandeo-label-safe block">{animal.earTag ?? labels.pendingEarTag}</span>
                          {!animal.earTag ? <span className="mt-1 inline-flex rounded-full border border-warning/30 bg-warning-muted px-2 py-0.5 text-[10px] font-semibold text-warning">{labels.pendingEarTag}</span> : null}
                          {animal.name ? (
                            <span className="mt-1 block text-xs font-normal text-muted-foreground">
                              {animal.name}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-muted-foreground">
                      {labels.sexLabels[animal.sex]}
                    </td>
                    <td className="px-4 py-4 text-muted-foreground">
                      {formatDate(animal.birthDate, locale, labels.noDate)}
                    </td>
                    <td className="px-4 py-4 text-muted-foreground">
                      {animal.breed || '-'}
                    </td>
                    <td className="px-4 py-4">
                      <AnimalStatusBadge animal={animal} labels={labels} />
                    </td>
                    <td className="px-4 py-4 text-muted-foreground">
                      <AnimalLotChips memberships={lotMembershipsByAnimalId.get(animal.id) ?? []} fallback={animal.lotId ? lotById.get(animal.lotId)?.name ?? '-' : '-'} />
                    </td>
                    <td className="px-4 py-4">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedAnimal(animal);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        {labels.detail.open}
                      </button>
                    </td>
                    {canEditFarmData ? <td className="px-4 py-4">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingAnimal(animal);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-sm font-semibold text-foreground transition hover:bg-accent/15 hover:text-primary"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        {labels.edit}
                      </button>
                    </td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <DashboardPagination
            page={safeCurrentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
            labels={labels.pagination}
            summary={labels.pagination.showingOf
              .replace('{start}', String(startIndex + 1))
              .replace('{end}', String(Math.min(startIndex + pageSize, sortedAnimals.length)))
              .replace('{total}', String(sortedAnimals.length))}
            pageSizeControl={
              <label className="inline-flex items-center gap-2 whitespace-nowrap text-sm text-muted-foreground">
                <span>{labels.pagination.rowsPerPage}</span>
                <SearchableSelect
                  aria-label={labels.pagination.rowsPerPage}
                  value={pageSize}
                  readOnly
                  onValueChange={(value) => {
                    setPageSize(Number(value));
                    setCurrentPage(1);
                  }}
                  className="rounded-md border border-border bg-background px-2 py-1 text-sm outline-none"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={30}>30</option>
                </SearchableSelect>
              </label>
            }
            className="mt-6"
          />
          </>
        )}
      </div>
      </section>
      
      {visibleSelectedAnimal ? (
        <AnimalDetailModal
          key={`detail-${visibleSelectedAnimal.id}`}
          locale={locale}
          farmId={farmId}
          animal={visibleSelectedAnimal}
          availableAnimals={animals}
          labels={labels}
          lots={activeLots}
          activeLotMemberships={lotMembershipsByAnimalId.get(visibleSelectedAnimal.id) ?? []}
          canUseLots={canUseLots}
          dairyEnabled={dairyEnabled}
          previewMode={previewMode}
          previewBase={previewBase}
          previewDetail={previewDetails?.[visibleSelectedAnimal.id]}
          previewGenealogy={previewGenealogies?.[visibleSelectedAnimal.id]}
          initialTab={animalTabParam ?? undefined}
          initialEdit={initialAnimalEdit || animalEditParam}
          onClose={handleCloseDetailModal}
        />
      ) : null}

      {canEditFarmData && editingAnimal ? (
        <EditAnimalModal
          key={`edit-${editingAnimal.id}`}
          locale={locale}
          farmId={farmId}
          animal={editingAnimal}
          labels={labels}
          lots={activeLots}
          canUseLots={canUseLots}
          onClose={() => setEditingAnimal(null)}
        />
      ) : null}

      {canEditFarmData && selectedAnimalIds.length > 0 ? (
        <BulkAnimalActions
          locale={locale}
          farmId={farmId}
          animals={animals}
          lots={activeLots}
          selectedAnimalIds={selectedAnimalIds}
          lotNamesByAnimalId={lotNamesByAnimalId}
          labels={labels}
          mode={bulkMode}
          lotOperation={lotOperation}
          selectedLotId={selectedLotId}
          onModeChange={setBulkMode}
          onLotOperationChange={setLotOperation}
          onLotChange={setSelectedLotId}
          onClear={() => {
            setSelectedAnimalIds([]);
            setBulkMode(null);
            setSelectedLotId('');
          }}
        />
      ) : null}
    </div>
  );
}

function SummaryPill({ value, label, tone }: { value: number; label: string; tone: 'active' | 'female' | 'male' }) {
  const config = {
    active: {
      icon: Users,
      className: 'text-primary bg-primary/10 group-hover:bg-primary/15',
    },
    female: {
      icon: Venus,
      className: 'text-female bg-female/10 group-hover:bg-female/15',
    },
    male: {
      icon: Mars,
      className: 'text-male bg-male/10 group-hover:bg-male/15',
    },
  }[tone];
  const Icon = config.icon;

  return (
    <span data-gandeo-metric="animal-summary" className="group flex min-w-0 flex-col items-center gap-2 rounded-xl px-2.5 py-3 text-center transition duration-200 hover:-translate-y-0.5 hover:bg-card hover:shadow-sm sm:flex-row sm:justify-center sm:gap-3 sm:text-left">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors ${config.className}`}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <strong className="gandeo-numeric block text-xl font-extrabold leading-none text-foreground">{value}</strong>
        <span className="mt-1 block whitespace-nowrap text-[10px] font-bold uppercase leading-none tracking-[0.08em] text-muted-foreground">{label}</span>
      </span>
    </span>
  );
}

function AnimalAvatar({
  animal,
  labels,
  primaryPhotoUrl,
  compact = false,
}: {
  animal: Animal;
  labels: Messages['dashboard']['animals'];
  primaryPhotoUrl?: string;
  compact?: boolean;
}) {
  if (primaryPhotoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={primaryPhotoUrl}
        alt={animal.name ?? animal.earTag ?? labels.pendingEarTag}
        className={`${compact ? 'h-10 w-10 rounded-xl' : 'h-11 w-11 rounded-2xl'} shrink-0 object-cover`}
      />
    );
  }

  return (
    <span className={`flex ${compact ? 'h-10 w-10 rounded-xl' : 'h-11 w-11 rounded-2xl'} shrink-0 items-center justify-center bg-muted text-[11px] font-semibold text-muted-foreground`}>
      {labels.detail.photoFallback}
    </span>
  );
}

function AnimalStatusBadge({
  animal,
  labels,
}: {
  animal: Animal;
  labels: Messages['dashboard']['animals'];
}) {
  return (
    <span className={`inline-flex shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${getStatusClass(animal.status)}`}>
      {labels.statusLabels[animal.status]}
    </span>
  );
}

function AnimalIxpStatusBadge({
  animal,
  labels,
}: {
  animal: Animal;
  labels: Messages['dashboard']['animals'];
}) {
  if (animal.ixpStatus === 'none') {
    return null;
  }

  const badgeClass = {
    pending: 'bg-warning-muted text-warning border border-warning/30',
    inscribed: 'bg-success-muted text-primary border border-primary/30',
    rejected: 'bg-danger-muted text-danger border border-danger/30',
  }[animal.ixpStatus as 'pending' | 'inscribed' | 'rejected'];

  return (
    <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wider font-bold ${badgeClass}`}>
      {labels.ixpStatuses[animal.ixpStatus as keyof typeof labels.ixpStatuses]}
    </span>
  );
}

function AnimalMeta({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-h-[4.5rem] flex flex-col justify-center rounded-xl border border-border bg-card px-2.5 py-2.5 sm:px-3">
      <dt className="break-words text-[10px] font-semibold uppercase leading-3 tracking-[0.04em] text-muted-foreground sm:text-[11px] sm:tracking-[0.08em]">{label}</dt>
      <dd className="mt-1 break-words font-semibold leading-4 text-foreground">{value}</dd>
    </div>
  );
}

function AnimalLotChips({
  memberships,
  fallback = '-',
}: {
  memberships: ActiveLotMembership[];
  fallback?: string;
}) {
  if (memberships.length === 0) {
    return <span className="text-sm text-muted-foreground">{fallback}</span>;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {memberships.map((membership) => (
        <span
          key={membership.id}
          className="max-w-36 truncate rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary"
          title={membership.lotName}
        >
          {membership.lotName}
        </span>
      ))}
    </div>
  );
}

function AnimalSortButton({
  label,
  column,
  sortKey,
  sortDirection,
  onSort,
}: {
  label: string;
  column: AnimalSortKey;
  sortKey: AnimalSortKey;
  sortDirection: SortDirection;
  onSort: (column: AnimalSortKey) => void;
}) {
  const active = sortKey === column;

  return (
    <button
      type="button"
      onClick={() => onSort(column)}
      className="inline-flex min-h-6 items-center gap-1.5 min-w-max whitespace-nowrap font-medium text-muted-foreground transition hover:text-foreground"
    >
      <span>{label}</span>
      <span className={`text-[11px] ${active ? 'opacity-100' : 'opacity-35'}`} aria-hidden="true">
        {active && sortDirection === 'asc' ? '↑' : '↓'}
      </span>
    </button>
  );
}
