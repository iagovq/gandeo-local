'use client';

import { Children, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

import {
  createWeightRecordAction,
  deleteTreatmentAction,
  deleteWeightRecordAction,
  linkDocumentToAnimalAction,
  setAnimalAncestorAction,
  trashAnimalAction,
  updateAnimalInlineAction,
  updateAnimalAction,
  uploadAnimalPhotoAction,
  updateAnimalLotsAction,
} from '@/app/dashboard/actions';
import {
  getFarmDocumentsAction,
  getAnimalDetailAction,
  getAnimalGenealogyAction,
} from '@/app/dashboard/animal-read.actions';
import { getDairyAnimalSnapshotAction } from '@/app/dashboard/dairy.actions';
import { DairyAnimalSummary } from '@/components/dashboard/dairy/DairyAnimalSummary';
import { GenealogyTree, type GenealogyNodeRole } from '@/components/dashboard/GenealogyTree';
import {
  AnimalDetailRecordEditor,
  type AnimalDetailRecordEditorState,
} from '@/components/dashboard/AnimalDetailRecordEditor';
import { AnimalFormFields } from '@/components/dashboard/AnimalFormFields';
import { OfflineActionForm } from '@/components/offline/OfflineActionForm';
import { ActionSubmitButton } from '@/components/ui/ActionSubmitButton';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { Camera, ChevronRight, ImagePlus, Pencil, Trash2, X } from 'lucide-react';
import type { AnimalGenealogy } from '@/lib/domain/animals/genealogy.service';
import { animalPhotoAcceptAttribute } from '@/lib/domain/animals/animal-photo-rules';
import type { Animal, AnimalDetail } from '@/lib/domain/animals/animal.types';
import type { DairyAnimalSnapshot } from '@/lib/domain/dairy-core/dairy-core.types';
import type { ActiveLotMembership, Lot } from '@/lib/domain/lots/lot.types';
import type { Document } from '@/lib/domain/documents/document.types';
import type { Locale } from '@/lib/i18n/config';
import { formatShortDate, getTodayInputValue } from '@/lib/i18n/date';
import { localizePath } from '@/lib/i18n/navigation';
import type { Messages } from '@/lib/i18n/request';
import { useAnimalMessages } from '@/components/dashboard/AnimalMessagesContext';
import { useFarmAccess } from '@/components/dashboard/FarmAccessContext';

type AnimalLabels = Messages['dashboard']['animals'];
type Tab = 'overview' | 'health' | 'breeding' | 'feeding' | 'weight' | 'photos' | 'genealogy' | 'documents' | 'economy';
type RecordDeleteState =
  | { type: 'treatment'; id: string; title: string }
  | { type: 'weight'; id: string; title: string }
  | null;

type GenealogyEditorState =
  | { mode: 'assign'; role: GenealogyNodeRole; relationship: 'mother' | 'father'; childAnimalId: string; currentParentId: string | null; excludedAnimalId: string }
  | { mode: 'edit'; animal: Animal }
  | null;

function isAnimalDetailTab(value: string | null | undefined): value is Tab {
  return Boolean(value && ['overview', 'health', 'breeding', 'feeding', 'weight', 'photos', 'genealogy', 'documents', 'economy'].includes(value));
}

function createPreviewAnimalDetail(animal: Animal): AnimalDetail {
  return {
    animal,
    events: [],
    photos: [],
    treatments: [],
    heatDetections: [],
    breedingEvents: [],
    births: [],
    birthInfo: null,
    weightRecords: [],
    documents: [],
    transactions: [],
    noteHistory: [],
    feedOverview: { assignments: [], lotAssignments: [], overrides: [], records: [], timeline: [] },
    gestationEvents: [],
  };
}

function createPreviewAnimalGenealogy(animal: Animal, animals: Animal[]): AnimalGenealogy {
  const toNode = (candidate: Animal | undefined) => candidate ? {
    animalId: candidate.id,
    earTag: candidate.earTag,
    name: candidate.name,
    breed: candidate.breed,
    birthDate: candidate.birthDate,
  } : null;
  const mother = animals.find((candidate) => candidate.earTag === animal.motherEarTag);

  return {
    animal: toNode(animal)!,
    mother: toNode(mother),
    father: toNode(animals.find((candidate) => candidate.earTag === animal.fatherEarTag)),
    maternalGrandmother: mother
      ? toNode(animals.find((candidate) => candidate.earTag === mother.motherEarTag))
      : null,
    descendants: animals
      .filter((candidate) => candidate.motherEarTag === animal.earTag || candidate.fatherEarTag === animal.earTag)
      .map((candidate) => toNode(candidate)!),
  };
}

const animalDetailRequests = new Map<string, Promise<AnimalDetail>>();
const ANIMAL_DETAIL_PRELOAD_TTL_MS = 15_000;
const emptyPreviewDocuments: Document[] = [];

function getAnimalDetailRequest(farmId: string, animalId: string) {
  const key = `${farmId}:${animalId}`;
  const existing = animalDetailRequests.get(key);
  if (existing) return existing;

  const request = getAnimalDetailAction({ farmId, animalId }).catch((error) => {
    animalDetailRequests.delete(key);
    throw error;
  });
  animalDetailRequests.set(key, request);
  window.setTimeout(() => {
    if (animalDetailRequests.get(key) === request) {
      animalDetailRequests.delete(key);
    }
  }, ANIMAL_DETAIL_PRELOAD_TTL_MS);
  return request;
}

export function preloadAnimalDetail(farmId: string, animalId: string) {
  void getAnimalDetailRequest(farmId, animalId).catch(() => undefined);
}

function consumeAnimalDetailRequest(farmId: string, animalId: string) {
  const key = `${farmId}:${animalId}`;
  const request = getAnimalDetailRequest(farmId, animalId);
  void request
    .finally(() => {
      if (animalDetailRequests.get(key) === request) {
        animalDetailRequests.delete(key);
      }
    })
    .catch(() => undefined);
  return request;
}

function formatDate(value: string | null, locale: Locale, fallback: string) {
  if (!value) {
    return fallback;
  }

  return formatShortDate(value, locale, { year: true });
}

function formatCurrency(value: string | number, locale: Locale) {
  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    style: 'currency',
    currency: 'EUR',
  }).format(Number(value));
}

function formatWeight(value: number, locale: Locale) {
  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  }).format(value);
}

function WeightChart({
  detail,
  label,
  observationsLabel,
  birthObservationLabel,
  locale,
  emptyLabel,
  noDate,
}: {
  detail: AnimalDetail;
  label: string;
  observationsLabel: string;
  birthObservationLabel: string;
  locale: Locale;
  emptyLabel: string;
  noDate: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const gradientId = useId().replaceAll(':', '');
  const birthWeight = detail.birthInfo?.offspring.weightKg;
  const points = [
    ...detail.weightRecords.map((record) => ({ ...record, isBirthWeight: false })),
    ...(detail.birthInfo && birthWeight != null ? [{
      id: `birth-${detail.birthInfo.birth.id}`,
      weightDate: detail.birthInfo.birth.birthDate,
      weightKg: birthWeight,
      createdAt: detail.birthInfo.birth.createdAt,
      isBirthWeight: true,
    }] : []),
  ].sort((left, right) => (
    left.weightDate.localeCompare(right.weightDate)
    || left.createdAt.localeCompare(right.createdAt)
    || left.id.localeCompare(right.id)
  ));

  if (points.length === 0) {
    return (
      <div
        data-testid="animal-weight-chart"
        className="grid min-h-48 place-items-center rounded-3xl border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground"
        role="img"
        aria-label={label}
      >
        {emptyLabel}
      </div>
    );
  }

  const weights = points.map((point) => point.weightKg);
  const minWeight = Math.min(...weights);
  const maxWeight = Math.max(...weights);
  const weightRange = maxWeight - minWeight;
  const domainPadding = Math.max(weightRange * 0.14, 2);
  const domainMin = Math.max(0, minWeight - domainPadding);
  const domainMax = maxWeight + domainPadding;
  const width = 320;
  const height = 120;
  const padding = { top: 20, right: 8, bottom: 16, left: 8 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const baseline = padding.top + plotHeight;
  const scaleX = (index: number) => points.length === 1
    ? padding.left + plotWidth / 2
    : padding.left + (index / (points.length - 1)) * plotWidth;
  const scaleY = (weight: number) => padding.top + ((domainMax - weight) / (domainMax - domainMin)) * plotHeight;
  const chartPoints = points.map((point, index) => ({
    ...point,
    x: scaleX(index),
    y: scaleY(point.weightKg),
  }));
  const linePath = chartPoints
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${chartPoints.at(-1)?.x.toFixed(1)} ${baseline} L ${chartPoints[0]?.x.toFixed(1)} ${baseline} Z`;
  const latestIndex = points.length - 1;
  const latest = points[latestIndex];
  const activePoint = activeIndex == null ? null : points[activeIndex];
  const activeChartPoint = activeIndex == null ? null : chartPoints[activeIndex];

  return (
    <article
      data-testid="animal-weight-chart"
      className="group min-w-0 overflow-hidden rounded-2xl border border-border/80 bg-background shadow-[0_1px_2px_rgba(20,48,38,0.03)] transition duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_12px_30px_rgba(20,48,38,0.08)]"
      onPointerLeave={(event) => {
        if (event.pointerType !== 'touch') setActiveIndex(null);
      }}
    >
      <div className="flex min-w-0 items-start justify-between gap-4 px-4 pt-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-tight text-foreground">{label}</p>
          <p className="mt-1 text-[11px] font-medium text-muted-foreground">
            {points.length} {observationsLabel}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="flex items-baseline justify-end gap-1.5 leading-none text-primary">
            <span className="font-mono text-xl font-bold tracking-tight">{formatWeight(latest.weightKg, locale)}</span>
            <span className="rounded-md bg-primary/8 px-1.5 py-1 text-[10px] font-bold text-primary">kg</span>
          </p>
          <p className="mt-2 inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
            {formatDate(latest.weightDate, locale, noDate)}
          </p>
        </div>
      </div>

      <div className="relative mx-3 mt-2" onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setActiveIndex(null);
      }}>
        <div className="relative">
          {activePoint && activeChartPoint ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute z-10 w-36 -translate-x-1/2 -translate-y-full rounded-xl border border-primary/15 bg-foreground px-3 py-2 text-center text-background shadow-xl"
              style={{
                left: `${Math.max(23, Math.min(77, activeChartPoint.x / width * 100))}%`,
                top: `${Math.max(24, activeChartPoint.y / height * 100)}%`,
              }}
            >
              <p className="text-[10px] font-medium opacity-70">{formatDate(activePoint.weightDate, locale, noDate)}</p>
              <p className="mt-0.5 font-mono text-sm font-bold">{formatWeight(activePoint.weightKg, locale)} <span className="font-sans text-[10px]">kg</span></p>
              {activePoint.isBirthWeight ? <p className="mt-0.5 text-[10px] font-medium opacity-70">{birthObservationLabel}</p> : null}
            </div>
          ) : null}

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-32 w-full touch-pan-y overflow-visible"
            preserveAspectRatio="none"
            role="img"
            aria-label={`${label}: ${points.length} ${observationsLabel}`}
            onPointerMove={(event) => {
              if (event.pointerType === 'touch' || points.length < 2) return;
              const bounds = event.currentTarget.getBoundingClientRect();
              const chartX = (event.clientX - bounds.left) / bounds.width * width;
              const nearestIndex = chartPoints.reduce((nearest, point, index) => (
                Math.abs(point.x - chartX) < Math.abs(chartPoints[nearest].x - chartX) ? index : nearest
              ), 0);
              setActiveIndex(nearestIndex);
            }}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" className="text-primary" stopColor="currentColor" stopOpacity="0.2" />
                <stop offset="100%" className="text-primary" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>

            <line x1={padding.left} x2={width - padding.right} y1={baseline} y2={baseline} className="stroke-border" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
            <path d={areaPath} fill={`url(#${gradientId})`} />
            {activeChartPoint ? (
              <line x1={activeChartPoint.x} x2={activeChartPoint.x} y1={padding.top} y2={baseline} className="stroke-primary/35" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
            ) : null}
            <path
              d={linePath}
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.25"
              vectorEffect="non-scaling-stroke"
              className="stroke-primary"
            />
          </svg>

          <div className="pointer-events-none absolute inset-0">
            {chartPoints.map((point, index) => {
              const isActive = index === activeIndex;
              const isLatest = index === latestIndex;
              return (
                <button
                  key={point.id}
                  type="button"
                  data-weight-point={point.id}
                  aria-label={`${formatDate(point.weightDate, locale, noDate)}: ${formatWeight(point.weightKg, locale)} kg${point.isBirthWeight ? `, ${birthObservationLabel}` : ''}`}
                  className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-all focus:outline-none focus:ring-2 focus:ring-primary/50 ${isActive || isLatest ? 'h-5 w-5 border-background bg-primary shadow-[0_0_0_3px_rgba(118,201,146,0.2)]' : 'h-4 w-4 border-primary bg-background'}`}
                  style={{ left: `${point.x / width * 100}%`, top: `${point.y / height * 100}%` }}
                  onPointerEnter={() => setActiveIndex(index)}
                  onFocus={() => setActiveIndex(index)}
                  onClick={() => setActiveIndex(index)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setActiveIndex(index);
                    }
                  }}
                />
              );
            })}
          </div>
        </div>
        <div className="mx-1 flex items-center justify-between border-t border-border/70 pb-3 pt-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          <span>{formatDate(points[0].weightDate, locale, noDate)}</span>
          <span>{formatDate(latest.weightDate, locale, noDate)}</span>
        </div>
      </div>
    </article>
  );
}

export function AnimalDetailModal({
  locale,
  farmId,
  animal,
  availableAnimals,
  labels,
  lots,
  activeLotMemberships,
  canUseLots,
  dairyEnabled,
  initialTab,
  initialEdit = false,
  previewMode = false,
  previewBase,
  previewDetail,
  previewGenealogy,
  onClose,
}: {
  locale: Locale;
  farmId: string;
  animal: Animal;
  availableAnimals: Animal[];
  labels: AnimalLabels;
  lots: Lot[];
  activeLotMemberships: ActiveLotMembership[];
  canUseLots: boolean;
  dairyEnabled: boolean;
  initialTab?: string;
  initialEdit?: boolean;
  previewMode?: boolean;
  previewBase?: string;
  previewDetail?: AnimalDetail;
  previewGenealogy?: AnimalGenealogy;
  onClose: () => void;
}) {
  const { canEditFarmData, canDeleteFarmData } = useFarmAccess();
  const router = useRouter();
  const dashboard = useAnimalMessages();
  const [loadedDetail, setDetail] = useState<AnimalDetail | null>(null);
  const detail = useMemo(
    () => previewMode ? previewDetail ?? createPreviewAnimalDetail(animal) : loadedDetail,
    [animal, loadedDetail, previewDetail, previewMode],
  );
  const [dairySummary, setDairySummary] = useState<DairyAnimalSnapshot | null>(null);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState<Tab>(() => (isAnimalDetailTab(initialTab) ? initialTab : 'overview'));
  const [isMobileSectionMenuOpen, setIsMobileSectionMenuOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadedGenealogy, setGenealogy] = useState<AnimalGenealogy | null>(null);
  const genealogy = useMemo(
    () => previewMode ? previewGenealogy ?? createPreviewAnimalGenealogy(animal, availableAnimals) : loadedGenealogy,
    [animal, availableAnimals, loadedGenealogy, previewGenealogy, previewMode],
  );
  const [genealogyError, setGenealogyError] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(initialEdit);
  const [recordEditor, setRecordEditor] = useState<AnimalDetailRecordEditorState>(null);
  const [recordDelete, setRecordDelete] = useState<RecordDeleteState>(null);
  const [documentPickerOpen, setDocumentPickerOpen] = useState(false);
  const [loadedFarmDocuments, setFarmDocuments] = useState<Document[] | null>(null);
  const farmDocuments = previewMode ? emptyPreviewDocuments : loadedFarmDocuments;
  const [documentSearch, setDocumentSearch] = useState('');
  const [genealogyEditor, setGenealogyEditor] = useState<GenealogyEditorState>(null);
  const [genealogyEditorError, setGenealogyEditorError] = useState<string | null>(null);
  const [genealogyEditorPending, setGenealogyEditorPending] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (previewMode) return;
    let active = true;

    consumeAnimalDetailRequest(farmId, animal.id)
      .then((result) => {
        if (active) {
          setDetail(result);
        }
      })
      .catch(() => {
        if (active) {
          setError(true);
        }
      });

    return () => {
      active = false;
    };
  }, [animal, animal.id, farmId, previewMode]);

  useEffect(() => {
    if (previewMode || !dairyEnabled) return;
    let active = true;
    getDairyAnimalSnapshotAction({ farmId, animalId: animal.id })
      .then((result) => { if (active) setDairySummary(result); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [animal.id, dairyEnabled, farmId, previewMode]);

  useEffect(() => {
    if (previewMode) return;
    if (!documentPickerOpen || farmDocuments) return;
    let active = true;
    getFarmDocumentsAction({ farmId })
      .then((documents) => {
        if (active) setFarmDocuments(documents);
      })
      .catch(() => {
        if (active) setFarmDocuments([]);
      });
    return () => {
      active = false;
    };
  }, [documentPickerOpen, farmDocuments, farmId, previewMode]);

  useEffect(() => {
    if (previewMode || tab !== 'genealogy' || genealogy || genealogyError) {
      return;
    }

    let active = true;

    getAnimalGenealogyAction({ farmId, animalId: animal.id })
      .then((result) => {
        if (active) {
          setGenealogy(result);
        }
      })
      .catch(() => {
        if (active) {
          setGenealogyError(true);
        }
      });

    return () => {
      active = false;
    };
  }, [animal, animal.id, availableAnimals, farmId, genealogy, genealogyError, previewMode, tab]);

  const tabs = useMemo<Array<{ id: Tab; label: string }>>(
    () => [
      { id: 'overview', label: labels.detail.tabs.overview },
      { id: 'health', label: labels.detail.tabs.health },
      { id: 'breeding', label: labels.detail.tabs.breeding },
      { id: 'feeding', label: labels.detail.tabs.feeding },
      { id: 'weight', label: labels.detail.tabs.weight },
      { id: 'photos', label: labels.detail.tabs.photos },
      { id: 'genealogy', label: labels.detail.tabs.genealogy },
      { id: 'documents', label: labels.detail.tabs.documents },
      { id: 'economy', label: labels.detail.tabs.economy },
    ],
    [labels],
  );

  const shownAnimal = detail?.animal ?? animal;
  const activeTab = tabs.find((item) => item.id === tab) ?? tabs[0];
  const reproductionTimeline = useMemo(() => {
    if (!detail) return [];

    const timeline = [
      ...detail.heatDetections.map((event) => ({
        id: `heat-${event.id}`,
        date: event.detectionDate,
        title: labels.detail.heat,
        meta: formatDate(event.detectionDate, locale, labels.noDate),
      })),
      ...detail.breedingEvents.map((event) => ({
        id: `breeding-${event.id}`,
        date: event.eventDate,
        title: labels.detail.breeding,
        meta: formatDate(event.eventDate, locale, labels.noDate),
      })),
      ...detail.births.map((event) => ({
        id: `birth-${event.id}`,
        date: event.birthDate,
        title: labels.detail.birth,
        meta: formatDate(event.birthDate, locale, labels.noDate),
      })),
      ...detail.gestationEvents.map((event) => {
        const weeks = typeof event.details.pregnancyWeeks === 'number' || typeof event.details.pregnancyWeeks === 'string'
          ? ` · ${event.details.pregnancyWeeks} sem.`
          : '';
        const treatment = typeof event.details.treatment === 'string' && event.details.treatment.trim()
          ? ` · ${event.details.treatment}`
          : '';
        return {
          id: `gestation-${event.id}`,
          date: event.eventDate,
          title: labels.detail.gestation,
          meta: `${formatDate(event.eventDate, locale, labels.noDate)} · ${labels.detail.gestationTypeLabels[event.eventType] ?? event.eventType}${event.outcome ? ` · ${labels.detail.gestationOutcomeLabels[event.outcome] ?? event.outcome}` : ''}${weeks}${treatment}`,
        };
      }),
    ];

    return timeline.sort((left, right) => right.date.localeCompare(left.date) || right.id.localeCompare(left.id));
  }, [detail, labels, locale]);

  function openGenealogyEditor(role: GenealogyNodeRole) {
    if (!genealogy || !isEditMode || !canEditFarmData) return;

    const relationship = role === 'grandmother' ? 'mother' : role;
    const childAnimalId = role === 'grandmother'
      ? genealogy.mother?.animalId
      : genealogy.animal.animalId;

    if (!childAnimalId) return;

    const currentParentId = role === 'grandmother'
      ? genealogy.maternalGrandmother?.animalId ?? null
      : role === 'mother'
        ? genealogy.mother?.animalId ?? null
        : genealogy.father?.animalId ?? null;

    setGenealogyEditorError(null);
    setGenealogyEditor({
      mode: 'assign',
      role,
      relationship,
      childAnimalId,
      currentParentId,
      excludedAnimalId: animal.id,
    });
  }

  function openAncestorAnimalEditor(animalId: string) {
    const ancestor = availableAnimals.find((candidate) => candidate.id === animalId);
    if (!ancestor || !isEditMode || !canEditFarmData) return;

    setGenealogyEditorError(null);
    setGenealogyEditor({ mode: 'edit', animal: ancestor });
  }

  async function reloadGenealogy() {
    const nextGenealogy = await getAnimalGenealogyAction({ farmId, animalId: animal.id });
    setGenealogy(nextGenealogy);
  }

  async function handleGenealogyAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!genealogyEditor || genealogyEditor.mode !== 'assign') return;

    setGenealogyEditorPending(true);
    setGenealogyEditorError(null);
    try {
      const result = await setAnimalAncestorAction({
        locale,
        farmId,
        childAnimalId: genealogyEditor.childAnimalId,
        parentAnimalId: genealogyEditor.currentParentId,
        relationship: genealogyEditor.relationship,
      });
      if (!result.ok) {
        setGenealogyEditorError(result.error);
        return;
      }

      await reloadGenealogy();
      setGenealogyEditor(null);
    } catch {
      setGenealogyEditorError('saveError');
    } finally {
      setGenealogyEditorPending(false);
    }
  }

  async function handleAncestorDetailsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!genealogyEditor || genealogyEditor.mode !== 'edit') return;

    setGenealogyEditorPending(true);
    setGenealogyEditorError(null);
    try {
      const result = await updateAnimalInlineAction(new FormData(event.currentTarget));
      if (!result.ok) {
        setGenealogyEditorError(result.error);
        return;
      }

      await reloadGenealogy();
      setGenealogyEditor(null);
    } catch {
      setGenealogyEditorError('saveError');
    } finally {
      setGenealogyEditorPending(false);
    }
  }

  function selectTab(nextTab: Tab) {
    setTab(nextTab);
    setIsMobileSectionMenuOpen(false);
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentTab: Tab) {
    const currentIndex = tabs.findIndex((item) => item.id === currentTab);
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex == null) return;

    event.preventDefault();
    const nextTab = tabs[nextIndex].id;
    selectTab(nextTab);
    requestAnimationFrame(() => {
      document.getElementById(`animal-detail-tab-${nextTab}`)?.focus();
    });
  }

  return (
    <ModalDialog
      labelledBy="animal-detail-modal-title"
      onClose={onClose}
      scrollMode="panel"
      panelClassName="flex max-h-[calc(100dvh-2rem)] max-w-5xl flex-col overflow-hidden sm:max-h-[calc(100dvh-4rem)]"
    >
      <div className="flex min-h-0 min-w-0 w-full flex-1 flex-col">
        <div className="relative min-w-0">
          <header className="relative flex min-w-0 flex-col gap-4 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-5">
            <div className="flex min-w-0 flex-1 items-start gap-3 pr-10 sm:gap-4 sm:pr-0">
              {canEditFarmData ? <AnimalPhotoDropTarget
                locale={locale}
                farmId={farmId}
                animalId={animal.id}
                photoUrl={detail?.photos[0]?.signedUrl ?? null}
                animalLabel={shownAnimal.name ?? shownAnimal.earTag ?? labels.pendingEarTag}
                labels={labels}
                detailTab={tab}
              /> : detail?.photos[0]?.signedUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={detail.photos[0].signedUrl} alt={shownAnimal.name ?? shownAnimal.earTag ?? labels.pendingEarTag} className="h-16 w-16 shrink-0 rounded-2xl object-cover sm:h-20 sm:w-20" />
              ) : (
                <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-muted text-muted-foreground sm:h-20 sm:w-20"><Camera className="h-6 w-6" /></span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase text-primary">{labels.detail.eyebrow}</p>
                <div className="mt-1 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-x-2 sm:flex sm:flex-wrap sm:items-center">
                  <h3 id="animal-detail-modal-title" className="col-span-2 min-w-0 break-words text-lg font-bold leading-tight text-foreground sm:flex-1 sm:text-2xl">
                    <span className="sm:hidden">{shownAnimal.earTag ?? labels.pendingEarTag}</span>
                    <span className="hidden sm:inline">
                      {shownAnimal.earTag ?? labels.pendingEarTag}
                      {shownAnimal.name ? ` · ${shownAnimal.name}` : ''}
                    </span>
                  </h3>
                  {shownAnimal.name ? (
                    <p className="min-w-0 truncate text-base font-bold leading-tight text-foreground sm:hidden" title={shownAnimal.name}>{shownAnimal.name}</p>
                  ) : <span className="sm:hidden" aria-hidden="true" />}
                  <div className="flex max-w-full shrink-0 flex-row flex-nowrap items-center justify-end gap-1 pt-0.5 text-right sm:gap-2">
                    <span className="shrink-0 whitespace-nowrap rounded-full border border-primary/25 bg-primary/10 px-1.5 py-1 text-[10px] font-semibold leading-4 text-primary sm:px-2 sm:text-[11px]">{labels.sexLabels[shownAnimal.sex]}</span>
                    <span className="shrink-0 whitespace-nowrap rounded-full border border-primary/25 bg-primary/10 px-1.5 py-1 text-[10px] font-semibold leading-4 text-primary sm:px-2 sm:text-[11px]">{labels.statusLabels[shownAnimal.status]}</span>
                  </div>
                </div>
                {!shownAnimal.earTag ? <p className="mt-2 rounded-xl border border-warning/30 bg-warning-muted px-3 py-2 text-xs leading-5 text-warning">{labels.pendingEarTagHelp}</p> : null}
              </div>
            </div>
            {canDeleteFarmData || canEditFarmData ? (
              <div className="mx-auto flex min-h-11 w-full max-w-sm min-w-0 items-stretch justify-center gap-2 sm:mx-0 sm:w-auto sm:shrink-0">
                {canDeleteFarmData ? (
                  <button
                    data-testid="animal-detail-trash-button"
                    type="button"
                    onClick={() => setIsDeleteConfirmOpen((open) => !open)}
                    className="gandeo-touch-target group inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl border border-danger/30 px-3 text-xs font-bold text-danger transition hover:bg-danger-muted focus:outline-none focus:ring-2 focus:ring-danger/25 sm:w-40 sm:flex-none"
                    aria-label={labels.detail.deleteButton}
                    title={labels.detail.deleteButton}
                  >
                    <Trash2 className="h-4 w-4 shrink-0 transition-transform group-hover:scale-110" aria-hidden="true" />
                    <span className="truncate">{labels.detail.deleteShort}</span>
                  </button>
                ) : null}
                {canEditFarmData ? (
                  <button
                    data-testid="animal-detail-edit-button"
                    type="button"
                    onClick={() => {
                      setRecordEditor(null);
                      setIsEditMode((open) => !open);
                    }}
                    className={`gandeo-touch-target inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl px-3 text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-primary/25 sm:w-40 sm:flex-none ${isEditMode ? 'bg-primary text-primary-foreground' : 'border border-primary/30 text-primary hover:bg-primary/10'}`}
                    aria-pressed={isEditMode}
                  >
                    <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{labels.edit}</span>
                  </button>
                ) : null}
              </div>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="gandeo-touch-target group absolute right-4 top-4 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted/50 text-muted-foreground transition-all hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring sm:static"
              aria-label={labels.detail.close}
            >
              <X className="h-4 w-4 transition-transform group-hover:rotate-90 group-hover:scale-110" />
            </button>
          </header>

          {canDeleteFarmData && isDeleteConfirmOpen ? (
            <div
              className="absolute right-5 top-[calc(100%+0.75rem)] z-30 w-[min(22rem,calc(100%-2.5rem))] rounded-2xl border border-danger/25 bg-card p-4 shadow-2xl"
              role="alertdialog"
              aria-label={labels.detail.deleteAnimal}
            >
              <p className="text-sm font-bold text-danger">{labels.detail.deleteAnimal}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{labels.detail.deleteHelp}</p>
              <p className="mt-3 text-sm font-semibold leading-6 text-foreground">{labels.detail.deleteConfirm}</p>
              <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setIsDeleteConfirmOpen(false)}
                  className="gandeo-touch-target h-11 rounded-full border border-border px-4 text-sm font-bold text-foreground transition hover:bg-muted"
                >
                  {labels.cancel}
                </button>
                <form action={trashAnimalAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="farmId" value={farmId} />
                  <input type="hidden" name="animalId" value={animal.id} />
                  <button
                    type="submit"
                    className="gandeo-touch-target inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-danger px-4 text-sm font-bold text-white transition hover:opacity-90 sm:w-auto"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    {labels.detail.confirmDelete}
                  </button>
                </form>
              </div>
            </div>
          ) : null}
        </div>

        <div
          className="hidden shrink-0 gap-2 overflow-x-auto border-b border-border px-5 py-3 md:flex"
          role="tablist"
          aria-label={labels.detail.sectionNavigation}
        >
          {tabs.map((item) => (
            <button
              key={item.id}
              id={`animal-detail-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              aria-controls={`animal-detail-panel-${item.id}`}
              tabIndex={tab === item.id ? 0 : -1}
              onClick={() => selectTab(item.id)}
              onKeyDown={(event) => handleTabKeyDown(event, item.id)}
              className={`gandeo-touch-target min-h-10 shrink-0 whitespace-nowrap rounded-full px-4 py-2.5 text-xs font-bold leading-5 transition ${
                tab === item.id
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="border-b border-border px-4 py-3 md:hidden">
          <button
            type="button"
            data-testid="animal-detail-mobile-section-picker"
            aria-label={`${isMobileSectionMenuOpen ? labels.detail.closeSectionNavigation : labels.detail.openSectionNavigation}: ${activeTab.label}`}
            aria-expanded={isMobileSectionMenuOpen}
            aria-controls="animal-detail-mobile-sections"
            onClick={() => setIsMobileSectionMenuOpen((open) => !open)}
            className="gandeo-touch-target group flex min-h-12 w-full min-w-0 items-center justify-between gap-3 rounded-[0.95rem] border border-border/80 bg-background/60 px-3 text-left transition-[background-color,border-color,transform] duration-200 hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1 focus:ring-offset-card active:scale-[0.98]"
          >
            <span className="min-w-0">
              <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{labels.detail.sectionNavigation}</span>
              <span className="mt-1 block truncate text-sm font-bold text-foreground">{activeTab.label}</span>
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
              <ChevronRight
                className={`h-5 w-5 transition-transform duration-300 ${isMobileSectionMenuOpen ? 'rotate-90' : 'rotate-0'}`}
                aria-hidden="true"
              />
            </span>
          </button>

          <AnimatePresence>
            {isMobileSectionMenuOpen ? (
              <motion.div
                id="animal-detail-mobile-sections"
                role="group"
                aria-label={labels.detail.sectionNavigation}
                className="overflow-hidden rounded-[1.15rem]"
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
                transition={reduceMotion
                  ? { duration: 0.08 }
                  : { type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
              >
                <div data-testid="animal-detail-mobile-section-options" className="mt-2 grid gap-1 rounded-[1.15rem] border border-border/80 bg-card/80 p-2 shadow-lg shadow-foreground/5">
                  {tabs.map((item, index) => (
                    <motion.div
                      key={item.id}
                      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={reduceMotion
                        ? { duration: 0.08 }
                        : { duration: 0.22, delay: 0.04 + index * 0.035, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <button
                        type="button"
                        aria-pressed={tab === item.id}
                        onClick={() => selectTab(item.id)}
                        className={`group flex min-h-12 w-full min-w-0 items-center justify-between gap-3 rounded-[0.95rem] px-3 text-sm font-semibold transition-[background-color,color,transform] duration-200 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1 focus:ring-offset-card active:scale-[0.98] ${
                          tab === item.id
                            ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                            : 'text-foreground hover:bg-muted'
                        }`}
                      >
                        <span className="min-w-0 break-words text-left">{item.label}</span>
                        <ChevronRight className={`h-4 w-4 shrink-0 transition-transform duration-200 ${tab === item.id ? 'text-primary-foreground' : 'text-muted-foreground group-hover:translate-x-0.5'}`} aria-hidden="true" />
                      </button>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        <div
          id={`animal-detail-panel-${tab}`}
          className="min-h-0 min-w-0 flex-1 overscroll-contain overflow-x-hidden overflow-y-auto p-4 sm:p-5"
          role="tabpanel"
          aria-labelledby={`animal-detail-tab-${tab}`}
          tabIndex={0}
        >
          {recordEditor ? (
            <AnimalDetailRecordEditor
              locale={locale}
              farmId={farmId}
              animalId={animal.id}
              availableAnimals={availableAnimals}
              state={recordEditor}
              labels={labels}
              dashboard={dashboard}
              onClose={() => setRecordEditor(null)}
            />
          ) : error ? (
            <p className="rounded-2xl border border-danger/25 bg-danger-muted px-4 py-3 text-sm text-danger">
              {labels.detail.loadError}
            </p>
          ) : !detail ? (
            <p className="rounded-2xl border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
              {labels.detail.loading}
            </p>
          ) : (
            <div className="min-w-0 space-y-4">
              {tab === 'overview' ? (
                <div className="space-y-4">
                  {dairyEnabled ? (
                    dairySummary
                      ? <DairyAnimalSummary data={dairySummary} labels={dashboard.dairy.animal} />
                      : <p className="rounded-2xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">{dashboard.dairy.animal.loading}</p>
                  ) : null}
                  {isEditMode ? (
                    <form action={updateAnimalAction} className="grid gap-4 rounded-2xl border border-primary/25 bg-primary/5 p-4 sm:grid-cols-2">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="farmId" value={farmId} />
                      <input type="hidden" name="animalId" value={animal.id} />
                      <input type="hidden" name="returnTo" value="animal-detail" />
                      <input type="hidden" name="detailAnimalId" value={animal.id} />
                      <input type="hidden" name="detailTab" value="overview" />
                      <AnimalFormFields locale={locale} labels={labels} lots={lots} animal={detail.animal} includeExitDate canUseLots={false} />
                      <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4 sm:col-span-2">
                        <button type="button" onClick={() => setIsEditMode(false)} className="h-11 rounded-full border border-border px-5 text-sm font-bold text-foreground transition hover:bg-muted">{labels.cancel}</button>
                        <button type="submit" className="h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:opacity-90">{labels.saveChanges}</button>
                      </div>
                    </form>
                  ) : (
                    <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <Info label={labels.birthDate} value={formatDate(detail.animal.birthDate, locale, labels.noDate)} />
                      <Info label={labels.entryDate} value={formatDate(detail.animal.entryDate, locale, labels.noDate)} />
                      <Info label={labels.exitDate} value={formatDate(detail.animal.exitDate, locale, labels.noDate)} />
                      <Info label={labels.breed} value={detail.animal.breed || '-'} />
                      <Info label={labels.ixpStatus} value={labels.ixpStatuses[detail.animal.ixpStatus] || '-'} />
                      <Info label={labels.ixpDate} value={formatDate(detail.animal.ixpDate, locale, labels.noDate)} />
                      <Info label={labels.origin} value={detail.animal.origin?.toLowerCase() === 'born' ? labels.originBorn : detail.animal.origin || '-'} />
                      <Info label={labels.motherEarTag} value={detail.animal.motherEarTag || '-'} />
                      <Info label={labels.notes} value={detail.animal.notes || '-'} wide />
                    </div>
                  )}
                  {!isEditMode && detail.birthInfo ? (
                    <section className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
                      <h3 className="text-sm font-bold text-foreground">{labels.detail.birthInfoTitle}</h3>
                      <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <Info
                          label={labels.birthDate}
                          value={`${formatDate(detail.birthInfo.birth.birthDate, locale, labels.noDate)}${detail.birthInfo.birth.birthTime ? ` · ${detail.birthInfo.birth.birthTime.slice(0, 5)}` : ''}`}
                        />
                        <Info label={labels.motherEarTag} value={detail.birthInfo.birth.mother?.earTag ?? '-'} />
                        <Info
                          label={dashboard.breedingModule.birthFields.sire}
                          value={detail.birthInfo.birth.sireStatus === 'unknown'
                            ? dashboard.breedingModule.birthFields.sireUnknown
                            : detail.birthInfo.birth.sire?.earTag ?? detail.birthInfo.birth.sireEarTag ?? detail.birthInfo.birth.sireName ?? '-'}
                        />
                        <Info label={dashboard.breedingModule.birthFields.birthPlace} value={detail.birthInfo.birth.birthPlace ?? '-'} />
                        <Info
                          label={dashboard.breedingModule.birthFields.difficulty}
                          value={dashboard.breedingModule.difficultyLabels[detail.birthInfo.birth.deliveryDifficulty ?? 'unknown']}
                        />
                        <Info
                          label={dashboard.breedingModule.birthFields.intervention}
                          value={dashboard.breedingModule.interventionLabels[detail.birthInfo.birth.deliveryIntervention ?? 'unknown']}
                        />
                        <Info
                          label={dashboard.breedingModule.birthFields.veterinarian}
                          value={detail.birthInfo.birth.veterinarianAttended == null
                            ? dashboard.breedingModule.difficultyLabels.unknown
                            : detail.birthInfo.birth.veterinarianAttended ? dashboard.breedingModule.yesNo.yes : dashboard.breedingModule.yesNo.no}
                        />
                        <Info
                          label={dashboard.breedingModule.birthFields.outcome}
                          value={dashboard.breedingModule.calvesOutcomeLabels[detail.birthInfo.offspring.outcome]}
                        />
                        <Info
                          label={dashboard.breedingModule.birthFields.weight}
                          value={detail.birthInfo.offspring.weightKg == null ? '-' : `${formatWeight(detail.birthInfo.offspring.weightKg, locale)} kg`}
                        />
                        <Info
                          label={dashboard.breedingModule.birthFields.suckling}
                          value={detail.birthInfo.offspring.sucklingStatus
                            ? dashboard.breedingModule.sucklingLabels[detail.birthInfo.offspring.sucklingStatus]
                            : dashboard.breedingModule.difficultyLabels.unknown}
                        />
                        {detail.birthInfo.offspring.notes ? <Info label={labels.notes} value={detail.birthInfo.offspring.notes} wide /> : null}
                      </div>
                    </section>
                  ) : null}
                  {detail.noteHistory.length > 0 ? (
                    <div className="min-w-0 rounded-2xl border border-border bg-muted/30 p-4">
                      <h4 className="text-sm font-bold text-foreground">{labels.detail.noteHistoryTitle}</h4>
                      <div className="mt-3 space-y-2">
                        {detail.noteHistory.slice(0, 5).map((version) => (
                          <div key={version.id} className="rounded-xl border border-border bg-background px-3 py-2">
                            <p className="break-words text-sm text-foreground">{version.note || '-'}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{formatShortDate(version.createdAt, locale, { year: true })}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {canUseLots && canEditFarmData ? (
                    <AnimalLotMembershipForm
                      locale={locale}
                      farmId={farmId}
                      animalId={animal.id}
                      lots={lots}
                      activeLotMemberships={activeLotMemberships}
                      labels={labels}
                      detailTab="overview"
                    />
                  ) : null}
                </div>
              ) : null}

              {tab === 'health' ? (
                <div className="space-y-4">
                  {isEditMode && canEditFarmData ? (
                    <button type="button" onClick={() => setRecordEditor({ type: 'new-treatment' })} className="gandeo-touch-target h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:opacity-90">
                      + {dashboard.healthModule.newTreatment}
                    </button>
                  ) : null}
                  <List empty={labels.detail.emptyHealth}>
                    {detail.treatments.map((treatment) => (
                      <EditableItem
                        key={treatment.id}
                        title={treatment.description}
                        meta={`${formatDate(treatment.treatmentDate, locale, labels.noDate)} · ${treatment.medication?.name ?? labels.detail.noMedication}`}
                        canEdit={isEditMode && canEditFarmData}
                        editLabel={labels.edit}
                        onEdit={() => setRecordEditor({ type: 'treatment', record: treatment })}
                        canDelete={isEditMode && canDeleteFarmData}
                        deleteLabel={labels.detail.deleteTreatment}
                        onDelete={() => setRecordDelete({ type: 'treatment', id: treatment.id, title: treatment.description })}
                      />
                    ))}
                  </List>
                </div>
              ) : null}

              {tab === 'breeding' ? (
                isEditMode && canEditFarmData ? (
                  <div className="space-y-5">
                    <EditableRecordGroup title={labels.detail.heat} empty={labels.detail.emptyBreeding} action={detail.animal.sex === 'female' ? <AddRecordButton label={dashboard.breedingModule.newHeat} onClick={() => setRecordEditor({ type: 'new-heat' })} /> : null}>
                      {detail.heatDetections.map((event) => <EditableItem key={event.id} title={labels.detail.heat} meta={`${formatDate(event.detectionDate, locale, labels.noDate)} · ${event.intensity}`} canEdit editLabel={labels.edit} onEdit={() => setRecordEditor({ type: 'heat', record: event })} />)}
                    </EditableRecordGroup>
                    <EditableRecordGroup title={labels.detail.breeding} empty={labels.detail.emptyBreeding} action={detail.animal.sex === 'female' ? <AddRecordButton label={dashboard.breedingModule.newBreeding} onClick={() => setRecordEditor({ type: 'new-breeding' })} /> : null}>
                      {detail.breedingEvents.map((event) => <EditableItem key={event.id} title={labels.detail.breeding} meta={`${formatDate(event.eventDate, locale, labels.noDate)} · ${event.sireName ?? event.sire?.earTag ?? '—'}`} canEdit editLabel={labels.edit} onEdit={() => setRecordEditor({ type: 'breeding', record: event })} />)}
                    </EditableRecordGroup>
                    <EditableRecordGroup title={labels.detail.gestation} empty={labels.detail.emptyBreeding} action={detail.animal.sex === 'female' ? <AddRecordButton label={dashboard.breedingModule.newGestation} onClick={() => setRecordEditor({ type: 'new-gestation' })} /> : null}>
                      {detail.gestationEvents.map((event) => <EditableItem key={event.id} title={labels.detail.gestation} meta={`${formatDate(event.eventDate, locale, labels.noDate)} · ${labels.detail.gestationTypeLabels[event.eventType] ?? event.eventType}`} canEdit editLabel={labels.edit} onEdit={() => setRecordEditor({ type: 'gestation', record: event })} />)}
                    </EditableRecordGroup>
                    <EditableRecordGroup title={labels.detail.birth} empty={labels.detail.emptyBreeding} action={detail.animal.sex === 'female' ? <AddRecordButton label={dashboard.breedingModule.newBirth} onClick={() => setRecordEditor({ type: 'new-birth' })} /> : null}>
                      {detail.births.map((event) => <EditableItem key={event.id} title={labels.detail.birth} meta={formatDate(event.birthDate, locale, labels.noDate)} canEdit editLabel={labels.edit} onEdit={() => setRecordEditor({ type: 'birth', record: event })} />)}
                    </EditableRecordGroup>
                  </div>
                ) : (
                  <List empty={labels.detail.emptyBreeding}>
                    {reproductionTimeline.map((event) => <Item key={event.id} title={event.title} meta={event.meta} />)}
                  </List>
                )
              ) : null}

              {tab === 'feeding' ? (
                <div className="space-y-4">
                  {isEditMode && canEditFarmData ? (
                    <button type="button" onClick={() => setRecordEditor({ type: 'new-feeding' })} className="gandeo-touch-target h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:opacity-90">
                      + {labels.detail.newFeedRecord}
                    </button>
                  ) : null}
                  <List empty={labels.detail.feedingEmpty}>
                    {detail.feedOverview.timeline.map((entry) => (
                      <Item
                        key={`${entry.source}-${entry.id}`}
                        title={entry.title}
                        meta={`${labels.detail.feedSourceLabels[entry.source]} · ${formatDate(entry.date, locale, labels.noDate)}${entry.endDate ? ` → ${formatDate(entry.endDate, locale, labels.noDate)}` : ''}${entry.quantityKg ? ` · ${entry.quantityKg} ${entry.quantityUnit}` : ''}`}
                      />
                    ))}
                  </List>
                </div>
              ) : null}

              {tab === 'weight' ? (
                <div className="space-y-4">
                  <WeightChart detail={detail} label={labels.detail.weightChart} observationsLabel={labels.detail.weightReadings} birthObservationLabel={labels.detail.birthWeightPoint} locale={locale} emptyLabel={labels.detail.emptyWeight} noDate={labels.noDate} />
                  {isEditMode && canEditFarmData ? (
                    <div className="space-y-4">
                      <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
                        <div className="flex min-w-0 items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-foreground">{dashboard.weightModule.newWeightTitle}</h3>
                            <p className="mt-1 text-xs leading-5 text-muted-foreground">{dashboard.weightModule.subtitle}</p>
                          </div>
                        </div>
                        <OfflineActionForm
                          action={createWeightRecordAction}
                          operation="field.weight.create"
                          farmId={farmId}
                          className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
                          data-testid="animal-weight-quick-add"
                        >
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="farmId" value={farmId} />
                          <input type="hidden" name="animalId" value={animal.id} />
                          <input type="hidden" name="source" value="manual" />
                          <input type="hidden" name="returnTo" value="animal-detail" />
                          <input type="hidden" name="detailAnimalId" value={animal.id} />
                          <input type="hidden" name="detailTab" value="weight" />
                          <label className="grid gap-1 text-xs font-semibold text-foreground">
                            {dashboard.weightModule.fields.weightKg}
                            <input required min="0" step="0.01" type="number" name="weightKg" className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-normal text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                          </label>
                          <label className="grid gap-1 text-xs font-semibold text-foreground">
                            {dashboard.weightModule.fields.weightDate}
                            <input required type="date" name="weightDate" defaultValue={getTodayInputValue()} className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-normal text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                          </label>
                          <ActionSubmitButton className="h-10 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:opacity-90" pendingLabel={dashboard.weightModule.saveWeight}>
                            {dashboard.weightModule.saveWeight}
                          </ActionSubmitButton>
                        </OfflineActionForm>
                      </div>
                      <EditableRecordGroup title={labels.detail.weightChart} empty={labels.detail.emptyWeight}>
                        {detail.birthInfo?.offspring.weightKg != null ? (
                          <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2">
                            <p className="text-sm font-semibold text-foreground">
                              {formatWeight(detail.birthInfo.offspring.weightKg, locale)} kg · {labels.detail.birthWeightPoint}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">{formatDate(detail.birthInfo.birth.birthDate, locale, labels.noDate)}</p>
                          </div>
                        ) : null}
                        {detail.weightRecords.map((record) => <EditableItem key={record.id} title={`${formatWeight(record.weightKg, locale)} kg`} meta={formatDate(record.weightDate, locale, labels.noDate)} canEdit editLabel={labels.edit} onEdit={() => setRecordEditor({ type: 'weight', record })} canDelete={isEditMode && canDeleteFarmData} deleteLabel={labels.detail.deleteWeight} onDelete={() => setRecordDelete({ type: 'weight', id: record.id, title: `${formatWeight(record.weightKg, locale)} kg` })} />)}
                      </EditableRecordGroup>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {tab === 'photos' ? (
                <div className="space-y-4">
                  {isEditMode && canEditFarmData ? <form action={uploadAnimalPhotoAction} className="rounded-2xl border border-dashed border-primary/35 bg-muted/40 p-4">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="farmId" value={farmId} />
                    <input type="hidden" name="animalId" value={animal.id} />
                    <input type="hidden" name="returnTo" value="animal-detail" />
                    <input type="hidden" name="detailAnimalId" value={animal.id} />
                    <input type="hidden" name="detailTab" value="photos" />
                    <label className="grid gap-2 text-sm font-semibold text-foreground">
                      {labels.detail.uploadPhoto}
                      <input
                        required
                        name="file"
                        type="file"
                        accept={animalPhotoAcceptAttribute}
                        className="block w-full rounded-2xl border border-border bg-card px-3 py-2 text-sm text-foreground file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-semibold file:text-primary-foreground"
                      />
                    </label>
                    <p className="mt-2 text-xs text-muted-foreground">{labels.detail.photoHelp}</p>
                    <button className="gandeo-touch-target mt-4 h-11 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground">
                      {labels.detail.savePhoto}
                    </button>
                  </form> : null}

                  {detail.photos.length === 0 ? (
                    <p className="rounded-2xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
                      {labels.detail.emptyPhotos}
                    </p>
                  ) : (
                    <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3">
                      {detail.photos.map((photo) => (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => setPreviewUrl(photo.signedUrl ?? null)}
                          className="overflow-hidden rounded-2xl border border-border bg-muted text-left"
                        >
                          {photo.signedUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={photo.signedUrl}
                              alt={photo.originalFilename}
                              className="aspect-square w-full object-cover"
                            />
                          ) : null}
                          <span className="block break-words px-3 py-2 text-xs font-medium text-muted-foreground">
                            {photo.originalFilename}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {tab === 'documents' ? (
                <div className="space-y-4">
                  {isEditMode && canEditFarmData ? (
                    <div className="space-y-3 rounded-2xl border border-primary/25 bg-primary/5 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-bold text-foreground">{labels.detail.associateDocument}</h3>
                          <p className="mt-1 text-xs text-muted-foreground">{labels.detail.associateDocumentHelp}</p>
                        </div>
                        <button type="button" onClick={() => setDocumentPickerOpen((value) => !value)} className="gandeo-touch-target h-10 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:opacity-90">
                          {documentPickerOpen ? labels.cancel : `+ ${labels.detail.associateDocument}`}
                        </button>
                      </div>
                      {documentPickerOpen ? (
                        <div className="space-y-3">
                          <input value={documentSearch} onChange={(event) => setDocumentSearch(event.target.value)} placeholder={labels.detail.documentSearchPlaceholder} className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" aria-label={labels.detail.documentSearchPlaceholder} />
                          {farmDocuments === null ? <p className="text-sm text-muted-foreground">{labels.detail.documentSearchLoading}</p> : (() => {
                            const linkedIds = new Set(detail.documents.map((document) => document.id));
                            const normalizedSearch = documentSearch.trim().toLocaleLowerCase();
                            const availableDocuments = farmDocuments.filter((document) => {
                              if (linkedIds.has(document.id)) return false;
                              if (!normalizedSearch) return true;
                              return `${document.title} ${document.invoiceNumber ?? ''} ${document.supplierName ?? ''}`.toLocaleLowerCase().includes(normalizedSearch);
                            }).slice(0, 8);
                            return availableDocuments.length > 0 ? (
                              <div className="grid gap-2">
                                {availableDocuments.map((document) => (
                                  <form key={document.id} action={linkDocumentToAnimalAction} className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3">
                                    <input type="hidden" name="locale" value={locale} />
                                    <input type="hidden" name="farmId" value={farmId} />
                                    <input type="hidden" name="returnTo" value="animal-detail" />
                                    <input type="hidden" name="detailAnimalId" value={animal.id} />
                                    <input type="hidden" name="detailTab" value="documents" />
                                    <input type="hidden" name="animalId" value={animal.id} />
                                    <input type="hidden" name="documentId" value={document.id} />
                                    <span className="min-w-0">
                                      <span className="block truncate text-sm font-semibold text-foreground">{document.title}</span>
                                      <span className="block truncate text-xs text-muted-foreground">{formatDate(document.documentDate ?? document.createdAt.slice(0, 10), locale, labels.noDate)}</span>
                                    </span>
                                    <button type="submit" className="gandeo-touch-target h-10 shrink-0 rounded-full border border-primary/40 px-4 text-sm font-bold text-primary transition hover:bg-primary/10">{labels.detail.associate}</button>
                                  </form>
                                ))}
                              </div>
                            ) : <p className="rounded-2xl border border-dashed border-border p-3 text-sm text-muted-foreground">{labels.detail.noDocumentsToAssociate}</p>;
                          })()}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  <List empty={labels.detail.emptyDocuments}>
                    {detail.documents.map((document) => (
                      <Item
                        key={document.id}
                        title={document.title}
                        meta={formatDate(document.documentDate ?? document.createdAt.slice(0, 10), locale, labels.noDate)}
                      />
                    ))}
                  </List>
                </div>
              ) : null}

              {tab === 'genealogy' ? (
                genealogyError ? (
                  <p className="rounded-2xl border border-danger/25 bg-danger-muted px-4 py-3 text-sm text-danger">
                    {labels.detail.genealogy.loadError}
                  </p>
                ) : !genealogy ? (
                  <p className="rounded-2xl border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
                    {labels.detail.genealogy.loading}
                  </p>
                ) : (
                  <GenealogyTree
                    genealogy={genealogy}
                    labels={labels.detail.genealogy}
                    isEditMode={isEditMode && canEditFarmData}
                    editLabel={labels.edit}
                    addLabel={labels.detail.genealogy.add}
                    onAddAncestor={openGenealogyEditor}
                    onSelectAnimal={(animalId) => {
                      const path = previewBase ?? localizePath(locale, '/dashboard/animals');
                      const params = new URLSearchParams({ farm: farmId, animalId, animalTab: 'genealogy' });
                      if (previewBase) params.set('view', 'animals');
                      router.push(`${path}?${params.toString()}`, { scroll: false });
                    }}
                    onEditAnimal={openAncestorAnimalEditor}
                  />
                )
              ) : null}

              {tab === 'economy' ? (
                <div className="space-y-4">
                  {isEditMode && canEditFarmData ? (
                    <button type="button" onClick={() => setRecordEditor({ type: 'new-transaction' })} className="gandeo-touch-target h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:opacity-90">
                      + {dashboard.economy.createMovement}
                    </button>
                  ) : null}
                  <List empty={labels.detail.emptyEconomy}>
                    {detail.transactions.map((transaction) => (
                      <EditableItem
                        key={transaction.id}
                        title={transaction.description}
                        meta={`${formatDate(transaction.date, locale, labels.noDate)} · ${formatCurrency(transaction.totalAmount, locale)}`}
                        canEdit={isEditMode && canEditFarmData}
                        editLabel={labels.edit}
                        onEdit={() => setRecordEditor({ type: 'transaction', record: transaction })}
                      />
                    ))}
                  </List>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <RecordDeleteDialog
        locale={locale}
        farmId={farmId}
        animalId={animal.id}
        detailTab={tab}
        state={recordDelete}
        labels={labels}
        onClose={() => setRecordDelete(null)}
      />

      {genealogyEditor ? (
        <GenealogyEditorDialog
          locale={locale}
          farmId={farmId}
          labels={labels}
          state={genealogyEditor}
          availableAnimals={availableAnimals}
          lots={lots}
          error={genealogyEditorError}
          pending={genealogyEditorPending}
          onChangeParent={(parentAnimalId) => setGenealogyEditor((current) => current?.mode === 'assign' ? { ...current, currentParentId: parentAnimalId } : current)}
          onAssign={handleGenealogyAssignment}
          onEdit={handleAncestorDetailsSubmit}
          onClose={() => {
            if (!genealogyEditorPending) {
              setGenealogyEditor(null);
              setGenealogyEditorError(null);
            }
          }}
        />
      ) : null}

      {previewUrl ? (
        <button
          type="button"
          onClick={() => setPreviewUrl(null)}
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 p-4"
          aria-label={labels.detail.closePhoto}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewUrl} alt={labels.detail.photoPreview} className="max-h-full max-w-full rounded-2xl object-contain" />
        </button>
      ) : null}
    </ModalDialog>
  );
}

function GenealogyEditorDialog({
  locale,
  farmId,
  labels,
  state,
  availableAnimals,
  lots,
  error,
  pending,
  onChangeParent,
  onAssign,
  onEdit,
  onClose,
}: {
  locale: Locale;
  farmId: string;
  labels: AnimalLabels;
  state: Exclude<GenealogyEditorState, null>;
  availableAnimals: Animal[];
  lots: Lot[];
  error: string | null;
  pending: boolean;
  onChangeParent: (parentAnimalId: string | null) => void;
  onAssign: (event: FormEvent<HTMLFormElement>) => void;
  onEdit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}) {
  const headingId = useId();
  const isAssignment = state.mode === 'assign';
  const relationshipLabel = isAssignment
    ? labels.detail.genealogy[state.role]
    : labels.detail.genealogy.ancestor;
  const eligibleAnimals = isAssignment
    ? availableAnimals.filter((candidate) => (
      candidate.id !== state.childAnimalId
      && candidate.id !== state.excludedAnimalId
      && candidate.sex === (state.relationship === 'mother' ? 'female' : 'male')
    ))
    : [];
  const errorLabel = error
    ? labels.errors[error as keyof typeof labels.errors] ?? labels.errors.saveError
    : null;

  return (
    <ModalDialog labelledBy={headingId} onClose={onClose} panelClassName="max-w-2xl p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{labels.detail.genealogy.title}</p>
          <h3 id={headingId} className="mt-2 break-words text-xl font-bold text-foreground">
            {isAssignment ? `${labels.detail.genealogy.add} ${relationshipLabel.toLocaleLowerCase()}` : `${labels.edit}: ${state.animal.earTag}`}
          </h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {isAssignment ? labels.detail.genealogy.addHelp : labels.detail.genealogy.editHelp}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="gandeo-touch-target grid h-11 w-11 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground transition hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring"
          aria-label={labels.detail.close}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {errorLabel ? (
        <p role="alert" className="mt-4 rounded-2xl border border-danger/25 bg-danger-muted px-4 py-3 text-sm text-danger">
          {errorLabel}
        </p>
      ) : null}

      {isAssignment ? (
        <form onSubmit={onAssign} className="mt-5 space-y-4">
          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-foreground">{relationshipLabel}</span>
            <SearchableSelect
              value={state.currentParentId ?? ''}
              onValueChange={(value) => onChangeParent(value || null)}
              placeholder={labels.detail.genealogy.selectAncestor}
              className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
              aria-label={relationshipLabel}
            >
              <option value="">{labels.detail.genealogy.noAncestor}</option>
              {eligibleAnimals.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.earTag}{candidate.name ? ` · ${candidate.name}` : ''}
                </option>
              ))}
            </SearchableSelect>
          </label>
          {eligibleAnimals.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border bg-muted/20 p-3 text-sm text-muted-foreground">
              {labels.detail.genealogy.noEligibleAncestors}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} disabled={pending} className="gandeo-touch-target h-11 rounded-full border border-border px-5 text-sm font-bold text-foreground transition hover:bg-muted disabled:opacity-50">
              {labels.cancel}
            </button>
            <button type="submit" disabled={pending} aria-busy={pending} className="gandeo-touch-target h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:opacity-90 disabled:cursor-wait disabled:opacity-60">
              {labels.saveChanges}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={onEdit} className="mt-5 grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="farmId" value={farmId} />
          <input type="hidden" name="animalId" value={state.animal.id} />
          <AnimalFormFields locale={locale} labels={labels} lots={lots} animal={state.animal} includeExitDate canUseLots={false} />
          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:col-span-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} disabled={pending} className="gandeo-touch-target h-11 rounded-full border border-border px-5 text-sm font-bold text-foreground transition hover:bg-muted disabled:opacity-50">
              {labels.cancel}
            </button>
            <button type="submit" disabled={pending} aria-busy={pending} className="gandeo-touch-target h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:opacity-90 disabled:cursor-wait disabled:opacity-60">
              {labels.saveChanges}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

function AnimalLotMembershipForm({
  locale,
  farmId,
  animalId,
  lots,
  activeLotMemberships,
  labels,
  detailTab,
}: {
  locale: Locale;
  farmId: string;
  animalId: string;
  lots: Lot[];
  activeLotMemberships: ActiveLotMembership[];
  labels: AnimalLabels;
  detailTab: Tab;
}) {
  const activeLotIds = new Set(activeLotMemberships.map((membership) => membership.lotId));

  return (
    <form action={updateAnimalLotsAction} className="min-w-0 rounded-2xl border border-border bg-muted/30 p-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="farmId" value={farmId} />
      <input type="hidden" name="animalId" value={animalId} />
      <input type="hidden" name="returnTo" value="animal-detail" />
      <input type="hidden" name="detailAnimalId" value={animalId} />
      <input type="hidden" name="detailTab" value={detailTab} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-foreground">{labels.detail.lotsTitle}</h4>
          <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">{labels.detail.lotsHelp}</p>
        </div>
        <button
          type="submit"
          className="gandeo-touch-target h-11 w-full shrink-0 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:opacity-90 sm:w-auto"
        >
          {labels.detail.saveLots}
        </button>
      </div>
      {lots.length > 0 ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {lots.map((lot) => (
            <label
              key={lot.id}
              className="flex items-start gap-3 rounded-2xl border border-border bg-card px-3 py-3 text-sm font-semibold text-foreground"
            >
              <input
                type="checkbox"
                name="lotIds"
                value={lot.id}
                defaultChecked={activeLotIds.has(lot.id)}
                className="mt-0.5 h-4 w-4 rounded border-border accent-[var(--primary)]"
              />
              <span className="min-w-0">
                    <span className="block break-words">{lot.name}</span>
                <span className="mt-1 block text-xs font-medium text-muted-foreground">
                  {labels.lots.purposeLabels[lot.purpose]}
                </span>
              </span>
            </label>
          ))}
        </div>
      ) : (
        <p className="mt-4 rounded-2xl border border-dashed border-border bg-card p-3 text-sm text-muted-foreground">
          {labels.detail.emptyLots}
        </p>
      )}
    </form>
  );
}

function AnimalPhotoDropTarget({
  locale,
  farmId,
  animalId,
  photoUrl,
  animalLabel,
  labels,
  detailTab,
}: {
  locale: Locale;
  farmId: string;
  animalId: string;
  photoUrl: string | null;
  animalLabel: string;
  labels: AnimalLabels;
  detailTab: Tab;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  function submitSelectedFile(file?: File) {
    if (file && inputRef.current) {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      inputRef.current.files = transfer.files;
    }

    if (inputRef.current?.files?.length) {
      formRef.current?.requestSubmit();
    }
  }

  return (
    <form
      ref={formRef}
      action={uploadAnimalPhotoAction}
      onDragEnter={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setIsDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsDragging(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        submitSelectedFile(event.dataTransfer.files[0]);
      }}
      className="shrink-0"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="farmId" value={farmId} />
      <input type="hidden" name="animalId" value={animalId} />
      <input type="hidden" name="returnTo" value="animal-detail" />
      <input type="hidden" name="detailAnimalId" value={animalId} />
      <input type="hidden" name="detailTab" value={detailTab} />
      <label
        className={`group relative flex h-16 w-16 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border bg-muted text-muted-foreground transition sm:h-20 sm:w-20 ${
          isDragging
            ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
            : 'border-border hover:border-primary/45 hover:bg-muted/80'
        }`}
        aria-label={labels.detail.uploadPhoto}
        title={labels.detail.uploadPhoto}
      >
        <input
          ref={inputRef}
          required
          name="file"
          type="file"
          accept={animalPhotoAcceptAttribute}
          className="sr-only"
          onChange={() => submitSelectedFile()}
        />
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoUrl}
            alt={animalLabel}
            className="h-full w-full object-cover"
          />
        ) : (
          <ImagePlus className="h-7 w-7" aria-hidden="true" />
        )}
        <span className="absolute inset-0 flex items-end justify-end bg-gradient-to-t from-black/35 via-black/0 to-transparent p-2 opacity-100 transition group-hover:from-black/45">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-background/95 text-foreground shadow-sm ring-1 ring-border">
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </span>
        <span className="sr-only">{labels.detail.uploadPhoto}</span>
      </label>
    </form>
  );
}

function Info({
  label,
  value,
  wide = false,
}: {
  label: string;
  value: string;
  wide?: boolean;
}) {
  return (
    <div className={`min-w-0 rounded-2xl border border-border bg-muted/40 p-4 ${wide ? 'sm:col-span-2 lg:col-span-3' : ''}`}>
      <p className="break-words text-xs font-bold uppercase text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

function List({
  children,
  empty,
}: {
  children: ReactNode;
  empty: string;
}) {
  const items = Children.toArray(children);

  if (items.length === 0) {
    return <p className="rounded-2xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">{empty}</p>;
  }

  return <div className="min-w-0 space-y-2">{items}</div>;
}

function Item({
  title,
  meta,
}: {
  title: string;
  meta: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-muted/30 p-4">
      <p className="break-words text-sm font-bold text-foreground">{title}</p>
      <p className="mt-1 break-words text-xs text-muted-foreground">{meta}</p>
    </div>
  );
}

function EditableItem({
  title,
  meta,
  canEdit,
  editLabel,
  onEdit,
  canDelete = false,
  deleteLabel,
  onDelete,
}: {
  title: string;
  meta: string;
  canEdit: boolean;
  editLabel: string;
  onEdit: () => void;
  canDelete?: boolean;
  deleteLabel?: string;
  onDelete?: () => void;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-2xl border border-border bg-muted/30 p-4">
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-bold text-foreground">{title}</p>
        <p className="mt-1 break-words text-xs text-muted-foreground">{meta}</p>
      </div>
      {canEdit || canDelete ? (
        <div className="flex shrink-0 items-center gap-2">
          {canDelete ? (
            <button
              type="button"
              onClick={onDelete}
              className="gandeo-touch-target inline-flex h-10 w-10 items-center justify-center rounded-full border border-danger/30 text-danger transition hover:bg-danger-muted focus:outline-none focus:ring-2 focus:ring-danger/25"
              aria-label={`${deleteLabel ?? editLabel}: ${title}`}
              title={deleteLabel ?? editLabel}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
          {canEdit ? (
            <button
              type="button"
              onClick={onEdit}
              className="gandeo-touch-target inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/25 text-primary transition hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/25 sm:w-auto sm:gap-2 sm:px-3"
              aria-label={`${editLabel}: ${title}`}
              title={editLabel}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{editLabel}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function RecordDeleteDialog({
  locale,
  farmId,
  animalId,
  detailTab,
  state,
  labels,
  onClose,
}: {
  locale: Locale;
  farmId: string;
  animalId: string;
  detailTab: Tab;
  state: RecordDeleteState;
  labels: AnimalLabels;
  onClose: () => void;
}) {
  if (!state) return null;

  const deleteAction = state.type === 'treatment' ? deleteTreatmentAction : deleteWeightRecordAction;
  const recordField = state.type === 'treatment' ? 'treatmentId' : 'recordId';
  const recordLabel = state.type === 'treatment' ? labels.detail.deleteTreatment : labels.detail.deleteWeight;
  const titleId = `animal-detail-record-delete-title-${state.type}`;

  return (
    <ModalDialog
      labelledBy={titleId}
      onClose={onClose}
      panelClassName="max-w-md p-5 sm:p-6"
    >
      <div data-testid="animal-detail-record-delete-dialog">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-danger">{recordLabel}</p>
        <h3 id={titleId} className="mt-2 break-words text-lg font-bold text-foreground">{labels.detail.deleteRecord}</h3>
        <p className="mt-2 break-words text-sm font-semibold text-foreground">{state.title}</p>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{labels.detail.deleteRecordConfirm}</p>
        <form action={deleteAction} className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="farmId" value={farmId} />
          <input type="hidden" name="animalId" value={animalId} />
          <input type="hidden" name="returnTo" value="animal-detail" />
          <input type="hidden" name="detailAnimalId" value={animalId} />
          <input type="hidden" name="detailTab" value={detailTab} />
          <input type="hidden" name={recordField} value={state.id} />
          <button
            type="button"
            onClick={onClose}
            className="gandeo-touch-target h-11 rounded-full border border-border px-4 text-sm font-bold text-foreground transition hover:bg-muted"
          >
            {labels.cancel}
          </button>
          <button
            type="submit"
            className="gandeo-touch-target inline-flex h-11 items-center justify-center gap-2 rounded-full bg-danger px-4 text-sm font-bold text-white transition hover:opacity-90"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {labels.detail.confirmDeleteRecord}
          </button>
        </form>
      </div>
    </ModalDialog>
  );
}

function AddRecordButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="gandeo-touch-target inline-flex min-h-10 items-center justify-center rounded-full border border-primary/25 px-3 text-xs font-bold text-primary transition hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/25"
    >
      + {label}
    </button>
  );
}

function EditableRecordGroup({ title, empty, action, children }: { title: string; empty: string; action?: ReactNode; children: ReactNode }) {
  const items = Children.toArray(children);

  return (
    <section className="min-w-0 rounded-2xl border border-border bg-muted/20 p-4">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-sm font-bold text-foreground">{title}</h4>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{items.length}</span>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {items.length > 0 ? items : <p className="rounded-xl border border-dashed border-border p-3 text-sm text-muted-foreground">{empty}</p>}
      </div>
    </section>
  );
}
