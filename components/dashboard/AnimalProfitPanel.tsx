'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';

import { EditAnimalModal } from '@/components/dashboard/EditAnimalModal';
import { AnimalProfileForm } from '@/components/dashboard/MarketValuationPanel';
import { DashboardPagination } from '@/components/dashboard/DashboardPagination';
import { useFarmAccess } from '@/components/dashboard/FarmAccessContext';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type { Lot } from '@/lib/domain/lots/lot.types';
import type { FarmMarketValuation } from '@/lib/domain/market-valuation/market-valuation.types';
import type { AnimalProfit } from '@/lib/domain/reports/animal-profit.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type SortKey =
  | 'earTag'
  | 'daysInFarm'
  | 'totalIncome'
  | 'totalExpense'
  | 'margin'
  | 'costPerDay'
  | 'roiPercent'
  | 'latestWeight'
  | 'adg';

type AnimalProfitPanelProps = {
  locale: Locale;
  animals: AnimalProfit[];
  labels: Messages['dashboard']['animalProfit'];
  farmId: string;
  fullAnimals: Animal[];
  lots: Lot[];
  animalLabels: Messages['dashboard']['animals'];
  canUseLots?: boolean;
  marketValuation?: FarmMarketValuation | null;
  marketLabels?: Messages['dashboard']['marketValuation'];
};

const defaultPageSize = 6;

function formatCurrency(value: number, locale: Locale) {
  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    style: 'currency',
    currency: 'EUR',
  }).format(value);
}

function formatNumber(value: number | null, locale: Locale, digits = 1) {
  if (value == null || !Number.isFinite(value)) {
    return '-';
  }

  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    maximumFractionDigits: digits,
  }).format(value);
}

function uniqueOptions(
  animals: AnimalProfit[],
  key: 'sex' | 'breed' | 'status' | 'lotName',
) {
  return Array.from(
    new Set(animals.map((animal) => animal[key]).filter(Boolean) as string[]),
  ).sort((a, b) => a.localeCompare(b));
}

export function AnimalProfitPanel({
  locale,
  animals,
  labels,
  farmId,
  fullAnimals,
  lots,
  animalLabels,
  canUseLots = true,
  marketValuation = null,
  marketLabels,
}: AnimalProfitPanelProps) {
  const { canEditFarmData } = useFarmAccess();
  const [sortKey, setSortKey] = useState<SortKey>('margin');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [sex, setSex] = useState('');
  const [breed, setBreed] = useState('');
  const [status, setStatus] = useState('');
  const [lot, setLot] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [editingAnimalId, setEditingAnimalId] = useState<string | null>(null);

  const editingAnimal = useMemo(() => {
    if (!editingAnimalId) return null;
    return fullAnimals.find((a) => a.id === editingAnimalId) ?? null;
  }, [fullAnimals, editingAnimalId]);

  const marketAnimals = useMemo(
    () => new Map((marketValuation?.animals ?? []).map((animal) => [animal.id, animal])),
    [marketValuation],
  );

  const filteredAnimals = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return animals
      .filter((animal) => !sex || animal.sex === sex)
      .filter((animal) => !breed || animal.breed === breed)
      .filter((animal) => !status || animal.status === status)
      .filter((animal) => !lot || animal.lotName === lot)
      .filter((animal) => {
        if (!query) return true;
        return [
          animal.earTag,
          animal.name,
          animal.breed,
          animal.status,
          animal.lotName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(query);
      })
      .toSorted((a, b) => {
        const aValue = a[sortKey];
        const bValue = b[sortKey];

        if (typeof aValue === 'string' || typeof bValue === 'string') {
          const result = String(aValue ?? '').localeCompare(String(bValue ?? ''));
          return sortDirection === 'asc' ? result : -result;
        }

        const result = Number(aValue ?? Number.NEGATIVE_INFINITY) - Number(bValue ?? Number.NEGATIVE_INFINITY);
        return sortDirection === 'asc' ? result : -result;
      });
  }, [animals, breed, lot, searchQuery, sex, sortDirection, sortKey, status]);

  const totalPages = Math.max(1, Math.ceil(filteredAnimals.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const visibleAnimals = filteredAnimals.slice(
    (safeCurrentPage - 1) * pageSize,
    safeCurrentPage * pageSize,
  );

  const totalMargin = filteredAnimals.reduce((sum, animal) => sum + animal.margin, 0);
  const averageCostPerDay =
    filteredAnimals.length > 0
      ? filteredAnimals.reduce((sum, animal) => sum + animal.costPerDay, 0) / filteredAnimals.length
      : 0;
  const bestRoi = filteredAnimals
    .map((animal) => animal.roiPercent)
    .filter((value): value is number => value != null)
    .toSorted((a, b) => b - a)[0] ?? null;

  function toggleSort(key: SortKey) {
    setCurrentPage(1);
    if (sortKey === key) {
      setSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }

    setSortKey(key);
    setSortDirection('desc');
  }

  function renderSortButton(column: SortKey, label: string) {
    return (
      <button
        type="button"
        onClick={() => toggleSort(column)}
        className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
      >
        {label}
        {sortKey === column ? (
          <span aria-hidden="true">{sortDirection === 'asc' ? '↑' : '↓'}</span>
        ) : null}
      </button>
    );
  }

  return (
    <section className="rounded-[1.75rem] border border-border bg-card p-5 shadow-sm md:p-6">
      <div className="grid gap-3 md:grid-cols-4">
        <Kpi label={labels.totalAnimals} value={filteredAnimals.length} />
        <Kpi label={labels.globalMargin} value={formatCurrency(totalMargin, locale)} tone={totalMargin >= 0 ? 'good' : 'bad'} />
        <Kpi label={labels.averageCostPerDay} value={formatCurrency(averageCostPerDay, locale)} />
        <Kpi label={labels.bestRoi} value={bestRoi == null ? '-' : `${formatNumber(bestRoi, locale, 1)}%`} tone="good" />
      </div>

      <div className="mt-5 grid gap-3 rounded-3xl border border-border bg-background p-4 md:grid-cols-2 lg:grid-cols-[0.8fr_1fr_0.9fr_0.9fr_minmax(15rem,1.25fr)]">
        <Filter label={labels.sex} value={sex} onChange={(value) => { setSex(value); setCurrentPage(1); }} options={uniqueOptions(animals, 'sex')} optionLabels={labels.sexLabels} allLabel={labels.all} />
        <Filter label={labels.breed} value={breed} onChange={(value) => { setBreed(value); setCurrentPage(1); }} options={uniqueOptions(animals, 'breed')} allLabel={labels.all} />
        <Filter label={labels.status} value={status} onChange={(value) => { setStatus(value); setCurrentPage(1); }} options={uniqueOptions(animals, 'status')} optionLabels={labels.statusLabels} allLabel={labels.all} />
        <Filter label={labels.lot} value={lot} onChange={(value) => { setLot(value); setCurrentPage(1); }} options={uniqueOptions(animals, 'lotName')} allLabel={labels.all} />
        <label className="block">
          <span className="mb-2 block text-sm font-medium text-foreground">{labels.searchAnimals}</span>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setCurrentPage(1);
              }}
              placeholder={labels.searchAnimals}
              className="h-11 w-full rounded-2xl border border-border bg-card pl-9 pr-4 text-sm font-medium text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/25"
            />
          </div>
        </label>
      </div>

      <div data-testid="animal-profit-mobile-list" className="mt-5 grid gap-3 md:hidden">
        <div key={`animal-profit-mobile-page-${safeCurrentPage}`} className="gandeo-pagination-page grid gap-3">
          {filteredAnimals.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-border bg-background px-4 py-8 text-center text-sm text-muted-foreground">
              {searchQuery.trim() ? labels.noSearchResults : labels.empty}
            </p>
          ) : (
            visibleAnimals.map((animal) => (
              <MobileProfitCard
                key={animal.animalId}
                animal={animal}
                locale={locale}
                labels={labels}
                editLabel={animalLabels.edit}
                marketAnimal={marketAnimals.get(animal.animalId)}
                marketValuation={marketValuation}
                marketLabels={marketLabels}
                canEditMarketData={canEditFarmData}
                onEdit={() => setEditingAnimalId(animal.animalId)}
              />
            ))
          )}
        </div>
      </div>

      <div data-testid="animal-profit-desktop-table" className="gandeo-table-shell gandeo-table-shell--large mt-5 hidden overflow-x-auto rounded-3xl border border-border md:block lg:overflow-visible">
        <table className="w-full min-w-[1120px] text-left text-sm">
          <thead className="gandeo-table-sticky-head bg-muted text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">{renderSortButton('earTag', labels.animal)}</th>
              <th className="px-4 py-3">{renderSortButton('daysInFarm', labels.daysInFarm)}</th>
              <th className="px-4 py-3">{marketLabels?.estimatedValue}</th>
              <th className="px-4 py-3">{renderSortButton('totalIncome', labels.income)}</th>
              <th className="px-4 py-3">{renderSortButton('totalExpense', labels.expenses)}</th>
              <th className="px-4 py-3">{labels.feedCost}</th>
              <th className="px-4 py-3">{renderSortButton('margin', labels.margin)}</th>
              <th className="px-4 py-3">{renderSortButton('costPerDay', labels.costPerDay)}</th>
              <th className="px-4 py-3">{renderSortButton('roiPercent', labels.roi)}</th>
              <th className="px-4 py-3">{renderSortButton('latestWeight', labels.weightAdg)}</th>
            </tr>
          </thead>
          <tbody key={`animal-profit-desktop-page-${safeCurrentPage}`} className="gandeo-pagination-page divide-y divide-border">
            {filteredAnimals.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-muted-foreground">
                  {searchQuery.trim() ? labels.noSearchResults : labels.empty}
                </td>
              </tr>
            ) : (
              visibleAnimals.map((animal) => (
                <tr 
                  key={animal.animalId}
                  onClick={() => setEditingAnimalId(animal.animalId)}
                  className="gandeo-motion-table-row cursor-pointer hover:bg-muted/50 transition-colors align-middle"
                >
                  <td className="px-4 py-4">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setEditingAnimalId(animal.animalId);
                      }}
                      className="block min-h-11 w-full rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                    >
                      <span className="sr-only">{animalLabels.edit}: </span>
                      <span className="font-semibold text-foreground">{animal.earTag}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {[animal.name, animal.breed, animal.lotName].filter(Boolean).join(' · ') || labels.noName}
                      </span>
                    </button>
                  </td>
                  <td className="px-4 py-4 text-muted-foreground">{animal.daysInFarm}</td>
                  <td className="px-4 py-4 font-semibold text-foreground">
                    <MarketValueCell
                      animal={marketAnimals.get(animal.animalId)}
                      valuation={marketValuation}
                      labels={marketLabels}
                      canEdit={canEditFarmData}
                      locale={locale}
                    />
                  </td>
                  <td className="px-4 py-4 font-semibold text-primary">{formatCurrency(animal.totalIncome, locale)}</td>
                  <td className="px-4 py-4 font-semibold text-danger">{formatCurrency(animal.totalExpense, locale)}</td>
                  <td className="px-4 py-4 text-muted-foreground">{formatCurrency(animal.feedCost, locale)}</td>
                  <td className={animal.margin >= 0 ? 'px-4 py-4 font-bold text-primary' : 'px-4 py-4 font-bold text-danger'}>{formatCurrency(animal.margin, locale)}</td>
                  <td className="px-4 py-4 text-muted-foreground">{formatCurrency(animal.costPerDay, locale)}</td>
                  <td className="px-4 py-4 text-muted-foreground">{animal.roiPercent == null ? '-' : `${formatNumber(animal.roiPercent, locale, 1)}%`}</td>
                  <td className="px-4 py-4 text-muted-foreground">
                    {animal.latestWeight == null ? '-' : `${formatNumber(animal.latestWeight, locale)} kg`}
                    <span className="block text-xs">
                      {animal.adg == null ? labels.noAdg : `${formatNumber(animal.adg, locale, 3)} kg/d`}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div data-testid="animal-profit-pagination">
        <DashboardPagination
          page={safeCurrentPage}
          totalPages={totalPages}
          labels={labels}
          onPageChange={setCurrentPage}
          summary={labels.showingOf
            .replace('{start}', String((safeCurrentPage - 1) * pageSize + 1))
            .replace('{end}', String(Math.min(safeCurrentPage * pageSize, filteredAnimals.length)))
            .replace('{total}', String(filteredAnimals.length))}
          pageSizeControl={
            <label className="inline-flex items-center gap-2 whitespace-nowrap text-sm text-muted-foreground">
              <span>{labels.rowsPerPage}</span>
              <SearchableSelect
                aria-label={labels.rowsPerPage}
                value={pageSize}
                readOnly
                onValueChange={(value) => {
                  setPageSize(Number(value));
                  setCurrentPage(1);
                }}
                className="rounded-md border border-border bg-background px-2 py-1 text-sm outline-none"
              >
                <option value={6}>6</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={30}>30</option>
              </SearchableSelect>
            </label>
          }
        />
      </div>

      {editingAnimal ? (
        <EditAnimalModal
          key={`edit-${editingAnimal.id}`}
          locale={locale}
          farmId={farmId}
          animal={editingAnimal}
          labels={animalLabels}
          lots={lots}
          canUseLots={canUseLots}
          onClose={() => setEditingAnimalId(null)}
        />
      ) : null}
    </section>
  );
}

function MobileProfitCard({
  animal,
  locale,
  labels,
  editLabel,
  marketAnimal,
  marketValuation,
  marketLabels,
  canEditMarketData,
  onEdit,
}: {
  animal: AnimalProfit;
  locale: Locale;
  labels: Messages['dashboard']['animalProfit'];
  editLabel: string;
  marketAnimal?: FarmMarketValuation['animals'][number];
  marketValuation?: FarmMarketValuation | null;
  marketLabels?: Messages['dashboard']['marketValuation'];
  canEditMarketData: boolean;
  onEdit: () => void;
}) {
  const marginTone = animal.margin >= 0
    ? 'border-primary/25 bg-primary/10 text-primary'
    : 'border-danger/25 bg-danger-muted text-danger';
  const animalDescription = [animal.name, animal.breed, animal.lotName]
    .filter(Boolean)
    .join(' · ') || labels.noName;
  const weight = animal.latestWeight == null
    ? '-'
    : `${formatNumber(animal.latestWeight, locale)} kg`;
  const adg = animal.adg == null
    ? labels.noAdg
    : `${formatNumber(animal.adg, locale, 3)} kg/d`;

  return (
    <article className="overflow-hidden rounded-3xl border border-border bg-background shadow-sm">
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-4">
        <div className="min-w-0">
          <h3 className="gandeo-label-safe text-base font-bold leading-5 text-foreground">{animal.earTag}</h3>
          <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">{animalDescription}</p>
          <span className="mt-2 inline-flex rounded-full bg-muted px-2.5 py-1 text-[11px] font-bold text-muted-foreground">
            {labels.statusLabels[animal.status as keyof typeof labels.statusLabels] ?? animal.status}
          </span>
        </div>
        <button
          type="button"
          onClick={onEdit}
          className="shrink-0 rounded-full border border-border bg-card px-3 py-2 text-xs font-bold text-primary transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring"
        >
          {editLabel}
        </button>
      </div>

      <dl className="grid grid-cols-2 gap-px bg-border">
        <MobileMetric label={labels.daysInFarm} value={String(animal.daysInFarm)} />
        {marketLabels ? <MobileMetric label={marketLabels.estimatedValue} value={marketAnimal?.market.centralValue == null ? '—' : formatCurrency(marketAnimal.market.centralValue, locale)} /> : null}
        <MobileMetric label={labels.costPerDay} value={formatCurrency(animal.costPerDay, locale)} />
        <MobileMetric label={labels.income} value={formatCurrency(animal.totalIncome, locale)} tone="good" />
        <MobileMetric label={labels.expenses} value={formatCurrency(animal.totalExpense, locale)} tone="bad" />
        <MobileMetric label={labels.feedCost} value={formatCurrency(animal.feedCost, locale)} />
        <MobileMetric label={labels.roi} value={animal.roiPercent == null ? '-' : `${formatNumber(animal.roiPercent, locale, 1)}%`} />
        <MobileMetric label={labels.weightAdg} value={weight} detail={adg} wide />
      </dl>

      <div className={`m-3 flex items-center justify-between gap-4 rounded-2xl border px-4 py-3 ${marginTone}`}>
        <span className="text-xs font-bold uppercase tracking-[0.1em]">{labels.margin}</span>
        <strong className="text-lg tabular-nums">{formatCurrency(animal.margin, locale)}</strong>
      </div>
      {marketAnimal && marketValuation && marketLabels && canEditMarketData ? (
        <details className="mx-3 mb-3 rounded-2xl border border-border bg-card px-3 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-primary">{marketLabels.configure}</summary>
          <AnimalProfileForm
            valuation={marketValuation}
            animalId={marketAnimal.id}
            stage={marketAnimal.market.stage}
            classification={marketAnimal.market.classification}
            yieldPercent={marketAnimal.market.yieldPercent}
            locale={locale}
            labels={marketLabels}
          />
        </details>
      ) : null}
    </article>
  );
}

function MarketValueCell({
  animal,
  valuation,
  labels,
  canEdit,
  locale,
}: {
  animal?: FarmMarketValuation['animals'][number];
  valuation?: FarmMarketValuation | null;
  labels?: Messages['dashboard']['marketValuation'];
  canEdit: boolean;
  locale: Locale;
}) {
  if (!animal || !labels) {
    return '—';
  }

  return (
    <div className="min-w-32">
      <span className="block font-bold text-foreground">
        {animal.market.centralValue == null ? '—' : formatCurrency(animal.market.centralValue, locale)}
      </span>
      <span className="mt-1 block text-xs font-medium text-muted-foreground">
        {labels.stages[animal.market.stage] ?? labels.unavailable}
      </span>
      {canEdit && valuation ? (
        <details onClick={(event) => event.stopPropagation()}>
          <summary className="mt-2 cursor-pointer text-xs font-semibold text-primary">{labels.configure}</summary>
          <AnimalProfileForm
            valuation={valuation}
            animalId={animal.id}
            stage={animal.market.stage}
            classification={animal.market.classification}
            yieldPercent={animal.market.yieldPercent}
            locale={locale}
            labels={labels}
          />
        </details>
      ) : null}
    </div>
  );
}

function MobileMetric({
  label,
  value,
  detail,
  tone = 'neutral',
  wide = false,
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: 'neutral' | 'good' | 'bad';
  wide?: boolean;
}) {
  const toneClass = {
    neutral: 'text-foreground',
    good: 'text-primary',
    bad: 'text-danger',
  }[tone];

  return (
    <div className={`${wide ? 'col-span-2' : ''} min-w-0 bg-background px-4 py-3`}>
      <dt className="break-words text-[10px] font-bold uppercase leading-4 tracking-[0.06em] text-muted-foreground">{label}</dt>
      <dd className={`mt-1 break-words text-sm font-bold tabular-nums ${toneClass}`}>{value}</dd>
      {detail ? <dd className="mt-0.5 break-words text-xs text-muted-foreground">{detail}</dd> : null}
    </div>
  );
}

function Kpi({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string | number;
  tone?: 'neutral' | 'good' | 'bad';
}) {
  const toneClass = {
    neutral: 'text-foreground',
    good: 'text-primary',
    bad: 'text-danger',
  }[tone];

  return (
    <div className="rounded-2xl border border-border bg-background p-4 text-center">
      <p className="text-xs font-semibold uppercase text-muted-foreground">{label}</p>
      <p className={`mt-2 text-2xl font-bold ${toneClass}`}>{value}</p>
    </div>
  );
}

function Filter({
  label,
  value,
  onChange,
  options,
  allLabel,
  optionLabels,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  allLabel: string;
  optionLabels?: Record<string, string>;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-foreground">{label}</span>
      <SearchableSelect
        value={value}
        onValueChange={onChange}
        className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {optionLabels?.[option] ?? option}
          </option>
        ))}
      </SearchableSelect>
    </label>
  );
}
