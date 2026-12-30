'use client';

import { LocalAssistantGate, type Profile } from './LocalAssistant';
import { GandinoVoiceCapture, type GandinoVoiceLabels } from '@/components/dashboard/GandinoVoiceCapture';
import { useState, useRef, useEffect } from 'react';
import { useReducedMotion } from '@/lib/ui/use-reduced-motion';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowUpRight, BarChart3, Camera, Check, ChevronDown, Copy, FileText, Grip, LayoutDashboard, Maximize2, Minimize2, PanelLeft, Paperclip, Plus, PlusCircle, RefreshCw, RotateCcw, Send, Sparkles, Square, SquarePen, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import Link from 'next/link';
import { localizePath, stripLocaleFromPathname } from '@/lib/i18n/navigation';
import type { Locale } from '@/lib/i18n/config';
import { GandeoThinkingOrb } from '@/components/ui/GandeoThinkingOrb';
import { GandinoIcon } from '@/components/icons/GandinoIcon';
import { LiquidReveal, LiquidSurface } from '@/components/ui/liquid';
import { ModalPortal } from '@/components/ui/ModalPortal';
import { confirmGandeoActionDraft, discardGandeoActionDraft } from '@/app/dashboard/gandeo-actions';
import { gandeoBotActionDraftSchema, type GandeoBotActionDraftDisplay } from '@/lib/ai/gandeo-bot-actions';
import { parseGandeoBotVisualBlocks, type GandeoBotVisualBlock } from '@/lib/ai/gandeo-bot-visuals';
import { GandeoBotVisuals } from '@/components/dashboard/GandeoBotVisuals';
import { GandinoChatSidebar } from '@/components/dashboard/GandinoChatSidebar';
import { deriveConversationTitle, type GandinoConversationSummary } from '@/lib/domain/gandeo/chat-history.types';

type UploadedDocRef = {
  id: string;
  title: string;
  filename: string;
  href: string;
};

type PendingAttachment = {
  id: string;
  file: File;
  previewUrl?: string;
};

type Message = {
  role: 'user' | 'assistant';
  content: string;
  visuals?: GandeoBotVisualBlock[];
  uploadedDocuments?: UploadedDocRef[];
  actionDraft?: GandeoBotActionDraftDisplay;
  actionDraftStatus?: 'pending' | 'saving' | 'saved' | 'discarded' | 'error' | 'permission_error' | 'unknown';
  isError?: boolean;
  retryPrompt?: string;
};

const MAX_CHAT_ATTACHMENTS = 4;
const MAX_CHAT_FILE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_CHAT_FILES = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.csv,.xls,.xlsx,.ppt,.pptx,application/pdf,image/jpeg,image/png,image/webp,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation';

function formatAttachmentBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type AssistantPanelSize = { width: number; height: number };
type ResizeEdge = 'top' | 'left' | 'corner';
const assistantPanelSizeKey = 'gandeo-assistant-panel-size-v1';

export type GandeoBotFeedbackLabels = {
  open: string;
  title: string;
  text: string;
  bug: string;
  suggestion: string;
  praise: string;
  messageLabel: string;
  placeholder: string;
  cancel: string;
  submit: string;
  sending: string;
  success: string;
  error: string;
};

export type GandeoBotSupportLabels = {
  title: string;
  text: string;
  reasonLabel: string;
  email: string;
  emailHint: string;
  whatsapp: string;
  whatsappHint: string;
  phonePlaceholder: string;
  openEmail: string;
  openWhatsapp: string;
  sending: string;
  success: string;
  recorded: string;
  phoneRequired: string;
  error: string;
};

export type GandeoBotActionLabels = {
  title: string;
  reviewBeforeSaving: string;
  birth: string;
  weight: string;
  animalNote: string;
  animalUpdate: string;
  animalCreate: string;
  treatment: string;
  heatDetection: string;
  breeding: string;
  pregnancyCheck: string;
  gestationEvent: string;
  lotMove: string;
  feedMovement: string;
  lot: string;
  product: string;
  quantity: string;
  unitCost: string;
  movementTypeValues: { in: string; out: string; adjustment: string };
  intensityValues: { weak: string; moderate: string; strong: string };
  methodValues: { visual: string; teaser: string; sensor: string; other: string; ai: string; natural: string; embryo_transfer: string; palpation: string; ultrasound: string; blood: string };
  resultValues: { positive: string; negative: string; uncertain: string; recheck: string };
  gestationEventTypeValues: { abortion: string; loss: string; weaning: string; other: string };
  gestationOutcomeValues: { positive: string; negative: string; uncertain: string; normal: string; complication: string; loss: string; unknown: string };
  expectedBirthDate: string;
  technician: string;
  sireBreed: string;
  operationalUnit: string;
  activityTypeValues: { grazing: string; sector_change: string; mowing: string; inspection: string; note: string; incident: string };
  incidentCategoryValues: { broken_fence: string; no_water: string; animal_out: string; poor_ground: string; other: string };
  priorityValues: { low: string; medium: string; high: string; urgent: string };
  createTask: string;
  pastureStatus: string;
  pastureStatusValues: { available: string; grazing: string; resting: string };
  areaHectares: string;
  pasture: string;
  sector: string;
  dueDate: string;
  incidentCategory: string;
  transactionDraft: string;
  transactionTypeValues: { expense: string; income: string };
  transactionCategoryValues: { feed: string; veterinary: string; medicine: string; transport: string; animals: string; machinery: string; fuel: string; insurance: string; administration: string; sales: string; other: string };
  totalAmount: string;
  remainsDraft: string;
  lotCreate: string;
  pastureCreate: string;
  feedProductCreate: string;
  purpose: string;
  purposeValues: { fattening: string; breeding: string; sales: string; quarantine: string; pasture: string; other: string };
  feedCategoryValues: { pasture: string; hay: string; grass_silage: string; corn_silage: string; concentrate: string; mineral: string; supplement: string; water: string; other: string };
  dailyConsumption: string;
  supplier: string;
  pastureNeedsWork: string;
  contactCreate: string;
  contactUpdate: string;
  documentUpdate: string;
  contactTypeValues: { supplier: string; customer: string; both: string; other: string };
  contactFields: { type: string; name: string; taxId: string; email: string; phone: string; notes: string };
  documentFields: { title: string; documentType: string; documentDate: string; supplierName: string; customerName: string; invoiceNumber: string; totalAmount: string; currency: string; notes: string };
  animalParentUpdate: string;
  parentRelationshipValues: { mother: string; father: string };
  feedPlanCreate: string;
  feedPlanLineAdd: string;
  feedPlanAssign: string;
  animalFeedRecord: string;
  feedStageValues: { calf: string; heifer: string; nurse: string; breeding_female: string; fattening: string; maintenance: string; lactating: string; dry_cow: string; transition: string; dairy_calf: string; custom: string };
  frequencyValues: { daily: string; weekly: string; as_needed: string; one_off: string };
  quantityUnitValues: { kg: string; g: string; l: string; unit: string };
  quantityScopeValues: { animal: string; lot: string; intake: string };
  quantityPerDay: string;
  targetKindValues: { animal: string; lot: string };
  replaceExisting: string;
  parentNotRecorded: string;
  medication: string;
  description: string;
  dosage: string;
  administeredBy: string;
  status: string;
  animal: string;
  mother: string;
  sire: string;
  date: string;
  time: string;
  place: string;
  difficulty: string;
  intervention: string;
  veterinarian: string;
  calves: string;
  tag: string;
  pendingTag: string;
  sex: string;
  outcome: string;
  weightKg: string;
  suckling: string;
  name: string;
  calfNotes: string;
  assistedBy: string;
  complications: string;
  notes: string;
  note: string;
  clearValue: string;
  animalUpdateFields: {
    earTag: string;
    name: string;
    sex: string;
    breed: string;
    birthDate: string;
    entryDate: string;
    exitDate: string;
    origin: string;
    motherEarTag: string;
    ixpStatus: string;
    ixpDate: string;
  };
  animalCreateFields: {
    breed: string;
    birthDate: string;
    entryDate: string;
    origin: string;
    motherEarTag: string;
  };
  ixpStatusValues: { none: string; pending: string; inscribed: string; rejected: string };
  treatmentTypeValues: { vaccination: string; treatment: string; deworming: string; surgery: string; other: string };
  treatmentStatusValues: { scheduled: string; completed: string; cancelled: string };
  yes: string;
  no: string;
  difficultyValues: { unassisted: string; easy: string; difficult: string; unknown: string };
  interventionValues: { none: string; assisted: string; cesarean: string; unknown: string };
  sexValues: { female: string; male: string; unknown: string };
  outcomeValues: { live: string; stillborn: string };
  sucklingValues: { alone: string; needs_help: string; not_suckling: string; unknown: string };
  confirm: string;
  selectReviewed: string;
  confirmSelected: string;
  batchStopped: string;
  discard: string;
  saving: string;
  saved: string;
  discarded: string;
  saveError: string;
  permissionError: string;
  checkBeforeRetry: string;
};

export type GandeoBotWidgetProps = {
  farmId?: string;
  farmName?: string;
  farmType?: 'beef_cattle' | 'dairy_cattle' | null;
  farmLocation?: string;
  locale: string;
  initiallyOpen?: boolean;
  variant?: 'floating' | 'workspace';
  onSwitchToAdvanced?: () => void;
  labels: {
    voice: GandinoVoiceLabels;
    title: string;
    placeholder: string;
    greeting: string;
    openLabel: string;
    closeLabel: string;
    expandLabel: string;
    collapseLabel: string;
    resizeLabel: string;
    resizeWidthLabel: string;
    resizeHeightLabel: string;
    sendLabel: string;
    errorMessage: string;
    invalidResponse: string;
    offlineMessage: string;
    thinking: string;
    loadingAssistant: string;
    retryLoad: string;
    feedback: GandeoBotFeedbackLabels;
    support: GandeoBotSupportLabels;
    actions: GandeoBotActionLabels;
  };
};

type ChatApiResponse = {
  content?: unknown;
  visuals?: unknown;
  supportRequired?: unknown;
  supportReason?: unknown;
  actionDraft?: unknown;
  actionDrafts?: unknown;
};

function getActionDraftDisplay(value: unknown): GandeoBotActionDraftDisplay | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const candidate = value as Record<string, unknown>;
  const parsed = gandeoBotActionDraftSchema.safeParse(candidate.draft);
  if (!parsed.success || !candidate.resolved || typeof candidate.resolved !== 'object') return undefined;
  const resolved = candidate.resolved as Record<string, unknown>;
  if (Object.values(resolved).some((entry) => entry !== undefined && typeof entry !== 'string')) return undefined;
  return {
    id: typeof candidate.id === 'string' ? candidate.id : undefined,
    draft: parsed.data,
    resolved: {
      motherLabel: resolved.motherLabel as string | undefined,
      sireLabel: resolved.sireLabel as string | undefined,
      animalLabel: resolved.animalLabel as string | undefined,
      medicationLabel: resolved.medicationLabel as string | undefined,
      lotLabel: resolved.lotLabel as string | undefined,
      productLabel: resolved.productLabel as string | undefined,
      unitLabel: resolved.unitLabel as string | undefined,
      pastureLabel: resolved.pastureLabel as string | undefined,
      sectorLabel: resolved.sectorLabel as string | undefined,
      contactLabel: resolved.contactLabel as string | undefined,
      documentLabel: resolved.documentLabel as string | undefined,
      parentLabel: resolved.parentLabel as string | undefined,
      feedPlanLabel: resolved.feedPlanLabel as string | undefined,
    },
  };
}

function getActionDate(draft: GandeoBotActionDraftDisplay['draft']) {
  if (draft.type === 'birth') return draft.birthDate;
  if (draft.type === 'weight') return draft.weightDate;
  if (draft.type === 'animal_note') return draft.eventDate;
  return '';
}

function getChatApiMessage(data: ChatApiResponse, fallback: string) {
  if (typeof data.content === 'string' && data.content.trim()) {
    return data.content;
  }

  return fallback;
}

function notifyAiLimitsChanged() {
  window.dispatchEvent(new CustomEvent('gandeo:ai-limits-changed'));
}

function LocalWorkspaceUnconfigured({
  farmId,
  farmName,
  locale,
  onSwitchToAdvanced,
}: {
  farmId: string;
  farmName?: string;
  locale: Locale;
  onSwitchToAdvanced?: () => void;
}) {
  const gl = locale === 'gl';
  const settingsHref = `${localizePath(locale, '/dashboard/settings/preferences')}?farm=${encodeURIComponent(farmId)}#gandino`;
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-var(--dashboard-header-height)-2rem)] max-w-2xl flex-col items-center justify-center px-4 py-10 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-primary/15 text-primary shadow-sm">
        <GandinoIcon size={42} aria-hidden="true" />
      </div>
      {farmName ? (
        <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground">
          {farmName}
        </span>
      ) : null}
      <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
        {gl ? 'Conecta o teu modelo de IA para usar Gandiño' : 'Conecta tu modelo de IA para usar Gandiño'}
      </h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
        {gl
          ? 'En Gandeo Local ti decides que IA usar: un modelo local no teu equipo (Ollama, LM Studio...) ou a túa propia conta/API. Se prefires traballar a man sen IA, entra directamente no modo avanzado.'
          : 'En Gandeo Local tú decides qué IA usar: un modelo local en tu equipo (Ollama, LM Studio...) o tu propia cuenta/API. Si prefieres trabajar a mano sin IA, entra directamente en el modo avanzado.'}
      </p>
      <div className="mt-7 flex flex-col gap-3 sm:flex-row">
        <Link
          href={settingsHref}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {gl ? 'Conectar modelo de IA' : 'Conectar modelo de IA'}
        </Link>
        {onSwitchToAdvanced ? (
          <button
            type="button"
            onClick={onSwitchToAdvanced}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
            {gl ? 'Entrar en modo avanzado' : 'Entrar en modo avanzado'}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function GandeoBotWidget(props: GandeoBotWidgetProps) {
  const isWorkspace = props.variant === 'workspace';
  const resolvedLocale: Locale = props.locale === 'gl' ? 'gl' : 'es';
  if (process.env.NEXT_PUBLIC_GANDEO_DESKTOP === '1' && props.farmId) {
    return (
      <LocalAssistantGate
        key={props.farmId}
        farmId={props.farmId}
        locale={resolvedLocale}
        openLabel={props.labels.openLabel}
        initiallyOpen={props.initiallyOpen}
        workspaceFallback={isWorkspace ? (state) => (
          state === 'loading' ? (
            <div className="mx-auto flex min-h-[60vh] max-w-2xl items-center justify-center px-4">
              <div className="h-10 w-10 animate-pulse rounded-full bg-primary/20" />
            </div>
          ) : (
            <LocalWorkspaceUnconfigured
              farmId={props.farmId!}
              farmName={props.farmName}
              locale={resolvedLocale}
              onSwitchToAdvanced={props.onSwitchToAdvanced}
            />
          )
        ) : undefined}
      >
        {profile => <FarmGandeoBotWidget key={profile.revision} {...props} profile={profile} />}
      </LocalAssistantGate>
    );
  }
  return <FarmGandeoBotWidget key={`${props.farmId ?? 'none'}:${props.locale}:${props.variant ?? 'floating'}`} {...props} />;
}

function FarmGandeoBotWidget({
  farmId,
  farmName,
  farmType,
  farmLocation,
  locale,
  labels,
  initiallyOpen = false,
  variant = 'floating',
  onSwitchToAdvanced,
  profile,
}: GandeoBotWidgetProps & {profile?: Profile}) {
  const isWorkspace = variant === 'workspace';
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(isWorkspace ? true : initiallyOpen);
  const [isExpanded, setIsExpanded] = useState(false);
  const reducedMotion = useReducedMotion();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const voiceInputBaseRef = useRef('');
  const [isDesktop, setIsDesktop] = useState(false);
  const [panelSize, setPanelSize] = useState<AssistantPanelSize | null>(null);
  const panelFrameRef = useRef<HTMLDivElement>(null);
  const stopResizeRef = useRef<(() => void) | null>(null);
  const chatStorageKey = farmId ? `gandeo:chat-history-v1:${farmId}` : null;
  const localConversationsKey = farmId ? `gandeo:local-conversations-v1:${farmId}` : null;
  const [messages, setMessages] = useState<Message[]>(() => (
    isWorkspace ? [] : [{ role: 'assistant', content: labels.greeting }]
  ));
  const [conversations, setConversations] = useState<GandinoConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [historyStorageMode, setHistoryStorageMode] = useState<'server' | 'local'>('server');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [isAttachMenuOpen, setIsAttachMenuOpen] = useState(false);
  const dragDepthRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const hydratedStorageRef = useRef(false);

  useEffect(() => {
    if (!isAttachMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(event.target as Node)) {
        setIsAttachMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsAttachMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isAttachMenuOpen]);

  const addFilesToAttachments = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    setAttachmentError(null);
    setAttachments((current) => {
      const next = [...current];
      for (const file of incoming) {
        if (next.length >= MAX_CHAT_ATTACHMENTS) {
          setAttachmentError(locale === 'gl'
            ? `Podes anexar ata ${MAX_CHAT_ATTACHMENTS} arquivos por mensaxe.`
            : `Puedes adjuntar hasta ${MAX_CHAT_ATTACHMENTS} archivos por mensaje.`);
          break;
        }
        if (file.size > MAX_CHAT_FILE_BYTES) {
          setAttachmentError(locale === 'gl'
            ? `"${file.name}" supera o límite de 10 MB.`
            : `"${file.name}" supera el límite de 10 MB.`);
          continue;
        }
        const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
        next.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl,
        });
      }
      return next;
    });
  };

  const removeAttachment = (id: string) => {
    setAttachments((current) => {
      const target = current.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return current.filter((item) => item.id !== id);
    });
    setAttachmentError(null);
  };

  const clearAttachments = () => {
    setAttachments((current) => {
      for (const item of current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      return [];
    });
    setAttachmentError(null);
  };

  const handleWorkspaceDragEnter = (event: React.DragEvent) => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFiles(true);
  };

  const handleWorkspaceDragOver = (event: React.DragEvent) => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleWorkspaceDragLeave = (event: React.DragEvent) => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFiles(false);
    }
  };

  const handleWorkspaceDrop = (event: React.DragEvent) => {
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFiles(false);
    if (event.dataTransfer?.files?.length) {
      addFilesToAttachments(event.dataTransfer.files);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  const handleComposerPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedFiles = Array.from(event.clipboardData?.files ?? []);
    if (pastedFiles.length > 0) {
      event.preventDefault();
      addFilesToAttachments(pastedFiles);
    }
  };

  useEffect(() => {
    if (!isWorkspace) return;
    queueMicrotask(() => {
      if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
        setIsSidebarOpen(true);
      }
    });
  }, [isWorkspace]);

  const readLocalConversationStore = (): Record<string, { summary: GandinoConversationSummary; messages: Message[] }> => {
    if (!localConversationsKey) return {};
    try {
      const raw = localStorage.getItem(localConversationsKey);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, { summary: GandinoConversationSummary; messages: Message[] }>) : {};
    } catch {
      return {};
    }
  };

  const writeLocalConversationStore = (store: Record<string, { summary: GandinoConversationSummary; messages: Message[] }>) => {
    if (!localConversationsKey) return;
    try {
      const entries = Object.entries(store)
        .sort((a, b) => b[1].summary.updatedAt.localeCompare(a[1].summary.updatedAt))
        .slice(0, 30);
      localStorage.setItem(localConversationsKey, JSON.stringify(Object.fromEntries(entries)));
    } catch {
      // Ignore storage quota errors.
    }
  };

  useEffect(() => {
    if (!isWorkspace || !farmId) return;
    let active = true;
    queueMicrotask(() => { if (active) setConversationsLoading(true); });
    void fetch(`/api/ai/conversations?farmId=${encodeURIComponent(farmId)}`)
      .then((res) => (res.ok ? res.json() : { unavailable: true }))
      .then((data: { conversations?: GandinoConversationSummary[]; unavailable?: boolean }) => {
        if (!active) return;
        if (data?.unavailable) {
          setHistoryStorageMode('local');
          const store = readLocalConversationStore();
          const localList = Object.values(store)
            .map((entry) => entry.summary)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          setConversations(localList);
        } else {
          setHistoryStorageMode('server');
          setConversations(Array.isArray(data?.conversations) ? data.conversations : []);
        }
      })
      .catch(() => {
        if (!active) return;
        setHistoryStorageMode('local');
        const store = readLocalConversationStore();
        setConversations(
          Object.values(store)
            .map((entry) => entry.summary)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        );
      })
      .finally(() => {
        if (active) setConversationsLoading(false);
      });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWorkspace, farmId]);

  const persistExchangeToHistory = async (params: {
    userContent: string;
    assistantContent: string;
    assistantVisuals: GandeoBotVisualBlock[];
    conversationId: string | null;
    nextMessages: Message[];
  }) => {
    if (!isWorkspace || !farmId) return;
    const nowIso = new Date().toISOString();

    const saveLocally = () => {
      const id = params.conversationId ?? `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const store = readLocalConversationStore();
      const existing = store[id];
      const summary: GandinoConversationSummary = existing
        ? { ...existing.summary, updatedAt: nowIso }
        : {
            id,
            farmId,
            title: deriveConversationTitle(params.userContent),
            createdAt: nowIso,
            updatedAt: nowIso,
          };
      const cleanMessages = params.nextMessages
        .filter((m) => !m.isError && !m.actionDraft && (m.content.trim() || (m.visuals && m.visuals.length > 0)))
        .slice(-30)
        .map((m) => ({
          role: m.role,
          content: m.content,
          ...(m.visuals && m.visuals.length > 0 ? { visuals: m.visuals } : {}),
        }));
      store[id] = { summary, messages: cleanMessages };
      writeLocalConversationStore(store);
      setActiveConversationId(id);
      setConversations((current) => [summary, ...current.filter((item) => item.id !== id)]);
    };

    if (historyStorageMode === 'local') {
      saveLocally();
      return;
    }

    try {
      const res = await fetch('/api/ai/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          farmId,
          conversationId: params.conversationId,
          userContent: params.userContent,
          assistantContent: params.assistantContent,
          assistantVisuals: params.assistantVisuals,
        }),
      });
      if (!res.ok) {
        setHistoryStorageMode('local');
        saveLocally();
        return;
      }
      const data = (await res.json()) as { conversation?: GandinoConversationSummary | null; unavailable?: boolean };
      if (data.unavailable || !data.conversation) {
        setHistoryStorageMode('local');
        saveLocally();
        return;
      }
      const saved = data.conversation;
      setActiveConversationId(saved.id);
      setConversations((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
    } catch {
      setHistoryStorageMode('local');
      saveLocally();
    }
  };

  const selectConversation = async (conversationId: string) => {
    if (!farmId || conversationId === activeConversationId) {
      if (typeof window !== 'undefined' && window.innerWidth < 768) setIsSidebarOpen(false);
      return;
    }
    stopGeneration();
    setActiveConversationId(conversationId);
    setSelectedDrafts(new Set());
    setBatchMessage(null);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }

    if (historyStorageMode === 'local' || conversationId.startsWith('local-')) {
      const store = readLocalConversationStore();
      const found = store[conversationId];
      setMessages(found?.messages ?? []);
      return;
    }

    try {
      const res = await fetch(`/api/ai/conversations/${encodeURIComponent(conversationId)}?farmId=${encodeURIComponent(farmId)}`);
      if (!res.ok) return;
      const data = (await res.json()) as { messages?: Array<{ role: 'user' | 'assistant'; content: string; visuals?: GandeoBotVisualBlock[] }> };
      setMessages(
        (data.messages ?? []).map((item) => ({
          role: item.role,
          content: item.content,
          ...(item.visuals && item.visuals.length > 0 ? { visuals: item.visuals } : {}),
        })),
      );
    } catch {
      // Keep current view if fetch fails.
    }
  };

  const deleteConversation = async (conversationId: string) => {
    if (!farmId) return;
    setConversations((current) => current.filter((item) => item.id !== conversationId));
    if (activeConversationId === conversationId) {
      setActiveConversationId(null);
      setMessages([]);
      if (chatStorageKey) {
        try { sessionStorage.removeItem(chatStorageKey); } catch { /* ignore */ }
      }
    }

    if (historyStorageMode === 'local' || conversationId.startsWith('local-')) {
      const store = readLocalConversationStore();
      delete store[conversationId];
      writeLocalConversationStore(store);
      return;
    }

    try {
      await fetch(`/api/ai/conversations/${encodeURIComponent(conversationId)}?farmId=${encodeURIComponent(farmId)}`, {
        method: 'DELETE',
      });
    } catch {
      // Non-fatal.
    }
  };

  useEffect(() => {
    if (!isWorkspace || !chatStorageKey) return;
    let active = true;
    hydratedStorageRef.current = false;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const raw = sessionStorage.getItem(chatStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (Array.isArray(parsed)) {
            const restored: Message[] = parsed
              .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
              .map((item): Message | null => {
                const role = item.role === 'user' || item.role === 'assistant' ? item.role : null;
                const content = typeof item.content === 'string' ? item.content : '';
                const visuals = parseGandeoBotVisualBlocks(item.visuals);
                if (!role || (!content.trim() && visuals.length === 0)) return null;
                return { role, content, visuals: visuals.length > 0 ? visuals : undefined };
              })
              .filter((item): item is Message => Boolean(item))
              .slice(-30);
            if (restored.length > 0) {
              setMessages(restored);
            }
          }
        }
      } catch {
        // Ignore unavailable or malformed browser session storage.
      } finally {
        hydratedStorageRef.current = true;
      }
    });
    return () => { active = false; };
  }, [isWorkspace, chatStorageKey]);

  useEffect(() => {
    if (!isWorkspace || !chatStorageKey || !hydratedStorageRef.current) return;
    try {
      const persistable = messages
        .filter((m) => !m.isError && !m.actionDraft && (m.content.trim() || (m.visuals && m.visuals.length > 0)))
        .slice(-30)
        .map((m) => ({
          role: m.role,
          content: m.content,
          ...(m.visuals && m.visuals.length > 0 ? { visuals: m.visuals } : {}),
        }));
      if (persistable.length === 0) {
        sessionStorage.removeItem(chatStorageKey);
      } else {
        sessionStorage.setItem(chatStorageKey, JSON.stringify(persistable));
      }
    } catch {
      // Ignore quota/storage errors.
    }
  }, [isWorkspace, chatStorageKey, messages]);

  const stopGeneration = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  };

  const copyMessage = async (index: number, text: string) => {
    if (!text.trim() || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      window.setTimeout(() => {
        setCopiedIndex((current) => (current === index ? null : current));
      }, 1800);
    } catch {
      // Ignore clipboard permission denials.
    }
  };
  function handleVoiceBusyChange(busy: boolean) {
    if (busy) voiceInputBaseRef.current = input.trimEnd();
    setVoiceBusy(busy);
    if (!busy) requestAnimationFrame(() => inputRef.current?.focus());
  }
  useEffect(() => {
    const field = inputRef.current;
    if (field) { field.style.height = 'auto'; field.style.height = `${Math.min(field.scrollHeight, 160)}px`; }
  }, [input, isOpen, isExpanded]);
  useEffect(() => {
    if (!isExpanded || !isOpen) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, [isExpanded, isOpen]);
  function collapseChat() { setIsExpanded(false); requestAnimationFrame(() => expandButtonRef.current?.focus()); }
  const localInstallation = process.env.NEXT_PUBLIC_GANDEO_LOCAL === '1';
  const [provider, setProvider] = useState<string>(localInstallation ? 'codex' : 'gandeo');
  const [isProviderMenuOpen, setIsProviderMenuOpen] = useState(false);
  const providerMenuRef = useRef<HTMLDivElement>(null);
  const [apiKey, setApiKey] = useState('');
  const [consent, setConsent] = useState(false);
  const needsKey = !profile && provider !== 'gandeo' && (!consent || (provider !== 'codex' && !/^[!-~]{12,512}$/.test(apiKey)));
  useEffect(() => {
    if (!isProviderMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (providerMenuRef.current && !providerMenuRef.current.contains(event.target as Node)) {
        setIsProviderMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsProviderMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isProviderMenuOpen]);
  function forgetKey() {
    setApiKey('');
    setConsent(false);
  }
  function closeChat() { forgetKey(); setIsOpen(false); setIsExpanded(false); }
  function handlePanelKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!isExpanded || event.defaultPrevented) return;
    if (event.key === 'Escape') { event.preventDefault(); collapseChat(); }
    if (event.key !== 'Tab') return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]'));
    const first = controls[0]; const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
  const [connected, setIsOnline] = useState(() => (
    typeof navigator === 'undefined' ? true : navigator.onLine
  ));
  const [selectedDrafts, setSelectedDrafts] = useState<Set<string>>(() => new Set());
  const [isConfirmingBatch, setIsConfirmingBatch] = useState(false);
  const batchInFlightRef = useRef(false);
  const [batchMessage, setBatchMessage] = useState<string | null>(null);
  const confirmingDraftsRef = useRef(new Set<number>());

  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)');
    const updateDesktop = () => setIsDesktop(media.matches);
    updateDesktop();
    media.addEventListener('change', updateDesktop);
    const restoreSize = window.requestAnimationFrame(() => {
      try {
        const stored = JSON.parse(localStorage.getItem(assistantPanelSizeKey) ?? 'null') as Partial<AssistantPanelSize> | null;
        if (stored && typeof stored.width === 'number' && typeof stored.height === 'number'
          && Number.isFinite(stored.width) && Number.isFinite(stored.height)) {
          setPanelSize({ width: stored.width, height: stored.height });
        }
      } catch { /* Ignore an unavailable or invalid local preference. */ }
    });
    return () => {
      window.cancelAnimationFrame(restoreSize);
      media.removeEventListener('change', updateDesktop);
      stopResizeRef.current?.();
    };
  }, []);

  useEffect(() => { if (!isOpen) stopResizeRef.current?.(); }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !farmId) return;
    const controller = new AbortController();
    void fetch(`/api/ai/chat?farmId=${encodeURIComponent(farmId)}`, { signal: controller.signal })
      .then(async (response) => response.ok ? response.json() : null)
      .then((payload: { drafts?: unknown[] } | null) => {
        if (!Array.isArray(payload?.drafts) || controller.signal.aborted) return;
        const recovered: Message[] = payload.drafts.flatMap((raw) => {
          const actionDraft = getActionDraftDisplay(raw);
          if (!actionDraft?.id) return [];
          const status = (raw as { status?: string }).status;
          return [{ role: 'assistant' as const, content: '', actionDraft, actionDraftStatus: status === 'pending' ? 'pending' as const : 'unknown' as const }];
        });
        setMessages((current) => {
          const known = new Set(current.map((message) => message.actionDraft?.id));
          return [...current, ...recovered.filter((message) => !known.has(message.actionDraft?.id))];
        });
      }).catch(() => undefined);
    return () => controller.abort();
  }, [isOpen, farmId]);

  function constrainPanelSize(width: number, height: number, frame: HTMLDivElement): AssistantPanelSize {
    const bottom = frame.getBoundingClientRect().bottom;
    const maxWidth = Math.max(320, window.innerWidth - 64);
    const maxHeight = Math.max(260, bottom - 88);
    return {
      width: Math.round(Math.min(maxWidth, Math.max(Math.min(360, maxWidth), width))),
      height: Math.round(Math.min(maxHeight, Math.max(Math.min(300, maxHeight), height))),
    };
  }

  function savePanelSize(size: AssistantPanelSize) {
    setPanelSize(size);
    try { localStorage.setItem(assistantPanelSizeKey, JSON.stringify(size)); } catch { /* Storage is optional. */ }
  }

  function startPanelResize(edge: ResizeEdge, event: React.PointerEvent<HTMLButtonElement>) {
    if (!isDesktop || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const frame = panelFrameRef.current;
    if (!frame) return;
    event.preventDefault();
    stopResizeRef.current?.();
    const initial = frame.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const pointerId = event.pointerId;
    const previousCursor = document.body.style.cursor;
    const previousSelect = document.body.style.userSelect;
    document.body.style.cursor = edge === 'top' ? 'ns-resize' : edge === 'left' ? 'ew-resize' : 'nwse-resize';
    document.body.style.userSelect = 'none';
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      const size = constrainPanelSize(
        edge === 'top' ? initial.width : initial.width + startX - next.clientX,
        edge === 'left' ? initial.height : initial.height + startY - next.clientY,
        frame,
      );
      frame.style.width = `${size.width}px`;
      frame.style.height = `${size.height}px`;
    };
    const stop = (next?: PointerEvent, persist = true) => {
      if (next && next.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousSelect;
      if (persist) savePanelSize(constrainPanelSize(frame.getBoundingClientRect().width, frame.getBoundingClientRect().height, frame));
      stopResizeRef.current = null;
    };
    stopResizeRef.current = () => stop(undefined, false);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  function resizePanelWithKeyboard(edge: ResizeEdge, event: React.KeyboardEvent<HTMLButtonElement>) {
    const frame = panelFrameRef.current;
    if (!frame) return;
    const horizontal = edge !== 'top' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight');
    const vertical = edge !== 'left' && (event.key === 'ArrowUp' || event.key === 'ArrowDown');
    if (!horizontal && !vertical) return;
    event.preventDefault();
    const rect = frame.getBoundingClientRect();
    const size = constrainPanelSize(
      rect.width + (horizontal ? event.key === 'ArrowLeft' ? 24 : -24 : 0),
      rect.height + (vertical ? event.key === 'ArrowUp' ? 24 : -24 : 0),
      frame,
    );
    savePanelSize(size);
  }

  useEffect(() => {
    const openAssistant = () => setIsOpen(true);
    const toggleAssistant = () => { forgetKey(); setIsOpen((open) => !open); };
    window.addEventListener('gandeo:open-assistant', openAssistant);
    window.addEventListener('gandeo:toggle-assistant-state', toggleAssistant);
    return () => {
      window.removeEventListener('gandeo:open-assistant', openAssistant);
      window.removeEventListener('gandeo:toggle-assistant-state', toggleAssistant);
    };
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('gandeo:assistant-open-state', { detail: isOpen }));
  }, [isOpen]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
    }
  }, [messages, isOpen, reducedMotion]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const isOnline = connected || profile?.provider === 'ollama' || profile?.provider === 'local';
  const sendMessage = async (overrideText?: string) => {
    const rawText = typeof overrideText === 'string' ? overrideText : input;
    const filesToUpload = typeof overrideText === 'string' ? [] : attachments;
    if (
      needsKey
      || (!rawText.trim() && filesToUpload.length === 0)
      || !farmId
      || isLoading
      || voiceBusy
      || batchInFlightRef.current
      || confirmingDraftsRef.current.size
    ) return;

    const userMsg = rawText.trim();
    const attachmentNames = filesToUpload.map((item) => item.file.name);
    const displayUserMsg = userMsg
      ? (attachmentNames.length > 0 ? `${userMsg}\n\n📎 ${attachmentNames.join(', ')}` : userMsg)
      : `📎 ${attachmentNames.join(', ')}`;

    if (typeof overrideText !== 'string') {
      setInput('');
      clearAttachments();
    }
    const newMessages: Message[] = [...messages, { role: 'user', content: displayUserMsg }];
    setMessages(newMessages);

    if (!isOnline) {
      setMessages([...newMessages, { role: 'assistant', content: labels.offlineMessage }]);
      return;
    }

    setIsLoading(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const uploadedDocs: UploadedDocRef[] = [];
      const failedUploads: string[] = [];

      if (filesToUpload.length > 0) {
        const uploadResults = await Promise.all(
          filesToUpload.map(async (item) => {
            const fd = new FormData();
            fd.append('farmId', farmId);
            fd.append('locale', locale);
            fd.append('file', item.file);
            if (userMsg) fd.append('notes', userMsg.slice(0, 500));
            const res = await fetch('/api/ai/upload-document', {
              method: 'POST',
              body: fd,
              signal: controller.signal,
            });
            if (!res.ok) return { ok: false as const, filename: item.file.name };
            const payload = (await res.json()) as { document?: UploadedDocRef };
            if (!payload.document) return { ok: false as const, filename: item.file.name };
            return { ok: true as const, document: payload.document };
          }),
        );

        for (const result of uploadResults) {
          if (result.ok) uploadedDocs.push(result.document);
          else failedUploads.push(result.filename);
        }

        // If user only attached files without a question, respond immediately with the archived document cards.
        if (!userMsg) {
          const uploadSummary = uploadedDocs.length > 0
            ? (locale === 'gl'
                ? `${uploadedDocs.length === 1 ? 'Documento arquivado' : `${uploadedDocs.length} documentos arquivados`} de forma segura. Ábreo para revisalo e lanzalo ao lector de IA antes de confirmar ningún dato.${failedUploads.length > 0 ? ` Non se puido subir: ${failedUploads.join(', ')}.` : ''}`
                : `${uploadedDocs.length === 1 ? 'Documento archivado' : `${uploadedDocs.length} documentos archivados`} de forma segura. Ábrelo para revisarlo y analizarlo con IA antes de confirmar ningún dato.${failedUploads.length > 0 ? ` No se pudo subir: ${failedUploads.join(', ')}.` : ''}`)
            : (locale === 'gl'
                ? `Non se puido subir ${failedUploads.join(', ')}. Comproba o formato (PDF, imaxe, Word ou Excel) e que non supere os 10 MB.`
                : `No se pudo subir ${failedUploads.join(', ')}. Comprueba el formato (PDF, imagen, Word o Excel) y que no supere los 10 MB.`);

          const nextMessages: Message[] = [
            ...newMessages,
            {
              role: 'assistant',
              content: uploadSummary,
              uploadedDocuments: uploadedDocs.length > 0 ? uploadedDocs : undefined,
              isError: uploadedDocs.length === 0,
            },
          ];
          setMessages(nextMessages);
          if (uploadedDocs.length > 0) {
            void persistExchangeToHistory({
              userContent: displayUserMsg,
              assistantContent: uploadSummary,
              assistantVisuals: [],
              conversationId: activeConversationId,
              nextMessages,
            });
          }
          return;
        }
      }

      const apiMessages = newMessages
        .filter((message) => !message.isError && message.content.trim())
        .slice(-30)
        .map((m, idx, arr) => {
          if (idx === arr.length - 1 && uploadedDocs.length > 0) {
            const docSummary = uploadedDocs.map((doc) => `${doc.title} (ID: ${doc.id})`).join(', ');
            return {
              role: m.role,
              content: `${userMsg}\n[Documentos recién archivados en esta explotación: ${docSummary}]`,
            };
          }
          return { role: m.role, content: m.content };
        });

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          farmId,
          locale,
          revision: profile?.revision,
          personal: profile || provider === 'gandeo' ? undefined : { provider, key: apiKey, consent },
          messages: apiMessages,
        }),
      });

      const data = (await res.json()) as ChatApiResponse;
      notifyAiLimitsChanged();

      if (!res.ok) {
        setMessages([
          ...newMessages,
          {
            role: 'assistant',
            content: getChatApiMessage(data, labels.errorMessage),
            uploadedDocuments: uploadedDocs.length > 0 ? uploadedDocs : undefined,
            isError: true,
            retryPrompt: userMsg,
          },
        ]);
        return;
      }


      const drafts = (Array.isArray(data.actionDrafts) ? data.actionDrafts : [data.actionDraft])
        .map(getActionDraftDisplay).filter((draft): draft is GandeoBotActionDraftDisplay => Boolean(draft?.id));
      const visuals = parseGandeoBotVisualBlocks(data.visuals);
      const rawAssistantText = typeof data.content === 'string' ? data.content.trim() : '';
      const assistantContent = rawAssistantText
        || (visuals.length > 0 || drafts.length > 0 || uploadedDocs.length > 0 ? '' : labels.invalidResponse);

      const nextMessages: Message[] = [
        ...newMessages,
        ...(drafts.length ? drafts.map((actionDraft, index): Message => ({
          role: 'assistant',
          content: index === 0 ? assistantContent : '',
          visuals: index === 0 && visuals.length > 0 ? visuals : undefined,
          uploadedDocuments: index === 0 && uploadedDocs.length > 0 ? uploadedDocs : undefined,
          actionDraft,
          actionDraftStatus: 'pending',
        })) : [{
          role: 'assistant' as const,
          content: assistantContent,
          visuals: visuals.length > 0 ? visuals : undefined,
          uploadedDocuments: uploadedDocs.length > 0 ? uploadedDocs : undefined,
        }]),
      ];
      setMessages(nextMessages);
      void persistExchangeToHistory({
        userContent: displayUserMsg,
        assistantContent,
        assistantVisuals: visuals,
        conversationId: activeConversationId,
        nextMessages,
      });
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      console.error(error);
      setMessages([
        ...newMessages,
        {
          role: 'assistant',
          content: isOnline ? labels.errorMessage : labels.offlineMessage,
          isError: true,
          retryPrompt: userMsg,
        },
      ]);
    } finally {
      abortControllerRef.current = null;
      setIsLoading(false);
    }
  };

  const setDraftStatus = (messageIndex: number, status: NonNullable<Message['actionDraftStatus']>) => {
    setMessages((current) => current.map((message, index) => (
      index === messageIndex ? { ...message, actionDraftStatus: status } : message
    )));
  };

  const confirmActionDraft = async (messageIndex: number) => {
    const message = messages[messageIndex];
    if (isLoading || voiceBusy || !farmId || !message?.actionDraft || confirmingDraftsRef.current.has(messageIndex) || !['pending', 'error', 'permission_error'].includes(message.actionDraftStatus ?? 'pending')) return false;
    confirmingDraftsRef.current.add(messageIndex);
    setDraftStatus(messageIndex, 'saving');
    try {
      const result = await confirmGandeoActionDraft(farmId, locale as Locale, message.actionDraft.id);
      if (result.ok) {
        setDraftStatus(messageIndex, 'saved');
        notifyAiLimitsChanged();
        router.refresh();
        return true;
      } else if (result.code === 'farm_permission_denied') {
        setDraftStatus(messageIndex, 'permission_error');
      } else if (result.code.startsWith('gandeo_action_')) {
        setDraftStatus(messageIndex, 'error');
      } else {
        setDraftStatus(messageIndex, 'unknown');
      }
    } catch (error) {
      console.error(error);
      setDraftStatus(messageIndex, 'unknown');
    } finally {
      confirmingDraftsRef.current.delete(messageIndex);
    }
    return false;
  };

  const confirmSelectedDrafts = async () => {
    if (isLoading || voiceBusy || batchInFlightRef.current || confirmingDraftsRef.current.size) return;
    batchInFlightRef.current = true;
    setIsConfirmingBatch(true); setBatchMessage(null);
    try {
      const indexes = messages.flatMap((message, index) => message.actionDraft?.id && selectedDrafts.has(message.actionDraft.id) && message.actionDraftStatus === 'pending' ? [index] : []);
      for (const index of indexes) {
        if (!await confirmActionDraft(index)) { setBatchMessage(labels.actions.batchStopped); break; }
        const id = messages[index].actionDraft?.id;
        setSelectedDrafts((current) => { const next = new Set(current); if (id) next.delete(id); return next; });
      }
    } finally { batchInFlightRef.current = false; setIsConfirmingBatch(false); }
  };

  const discardActionDraft = async (messageIndex: number) => {
    const draftId = messages[messageIndex]?.actionDraft?.id;
    if (isLoading || voiceBusy || !farmId || !draftId || confirmingDraftsRef.current.has(messageIndex)) return;
    confirmingDraftsRef.current.add(messageIndex);
    setDraftStatus(messageIndex, 'saving');
    try {
      const result = await discardGandeoActionDraft(farmId, draftId);
      setDraftStatus(messageIndex, result.ok ? 'discarded' : 'unknown');
    } catch {
      setDraftStatus(messageIndex, 'unknown');
    } finally {
      confirmingDraftsRef.current.delete(messageIndex);
    }
  };

  if (!farmId) return null;

  const isGl = locale === 'gl';
  const hasConversation = isWorkspace ? messages.length > 0 : messages.length > 1;
  const quickPrompts = isGl
    ? [
        {
          title: 'Gráfica de pesos',
          subtitle: 'Evolución real dun animal',
          prompt: 'Fai unha gráfica coa evolución de pesos da vaca con máis pesadas rexistradas.',
          icon: BarChart3,
        },
        {
          title: 'Resumo económico',
          subtitle: 'Ingresos, gastos e balance',
          prompt: 'Amósame un resumo visual con indicadores de ingresos, gastos e balance deste mes.',
          icon: Sparkles,
        },
        farmType === 'dairy_cattle'
          ? {
              title: 'Produción de leite',
              subtitle: 'Evolución e alertas activas',
              prompt: 'Amósame unha gráfica da produción recente de leite e un resumo das alertas activas.',
              icon: BarChart3,
            }
          : {
              title: 'Vacas preñadas e partos',
              subtitle: 'Táboa de próximos partos',
              prompt: 'Que vacas están preñadas agora mesmo e cales son os próximos partos previstos? Amósao nunha táboa.',
              icon: Sparkles,
            },
        {
          title: 'Rexistrar un dato',
          subtitle: 'Pesada, parto, tratamento ou gasto',
          prompt: 'Quero rexistrar unha pesada, un parto ou un tratamento. Que datos necesitas?',
          icon: PlusCircle,
        },
      ]
    : [
        {
          title: 'Gráfica de pesos',
          subtitle: 'Evolución real de un animal',
          prompt: 'Hazme una gráfica con la evolución de pesos de la vaca con más pesadas registradas.',
          icon: BarChart3,
        },
        {
          title: 'Resumen económico',
          subtitle: 'Ingresos, gastos y balance',
          prompt: 'Muéstrame un resumen visual con indicadores de ingresos, gastos y balance de este mes.',
          icon: Sparkles,
        },
        farmType === 'dairy_cattle'
          ? {
              title: 'Producción de leche',
              subtitle: 'Evolución y alertas activas',
              prompt: 'Muéstrame una gráfica de la producción reciente de leche y un resumen de las alertas activas.',
              icon: BarChart3,
            }
          : {
              title: 'Vacas preñadas y partos',
              subtitle: 'Tabla de próximos partos',
              prompt: '¿Qué vacas están preñadas ahora mismo y cuáles son los próximos partos previstos? Muéstralo en una tabla.',
              icon: Sparkles,
            },
        {
          title: 'Registrar un dato',
          subtitle: 'Pesada, parto, tratamiento o gasto',
          prompt: 'Quiero registrar una pesada, un parto o un tratamiento. ¿Qué datos necesitas?',
          icon: PlusCircle,
        },
      ];

  const resetConversation = () => {
    stopGeneration();
    setActiveConversationId(null);
    setMessages(isWorkspace ? [] : [{ role: 'assistant', content: labels.greeting }]);
    if (chatStorageKey) {
      try { sessionStorage.removeItem(chatStorageKey); } catch { /* ignore */ }
    }
    setSelectedDrafts(new Set());
    setBatchMessage(null);
  };

  const chatInner = (
    <>
            {/* Header */}
            <div className={`flex shrink-0 items-center justify-between gap-2 px-4 py-2.5 sm:px-5 ${isWorkspace ? 'border-b border-border/50 bg-background/80 backdrop-blur-md' : 'border-b border-border bg-muted/30 py-3 backdrop-blur-md sm:px-6 sm:py-4'}`}>
              <div className="flex min-w-0 items-center gap-2.5">
                {isWorkspace ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsSidebarOpen((open) => !open)}
                      aria-label={isSidebarOpen ? (isGl ? 'Ocultar historial' : 'Ocultar historial') : (isGl ? 'Abrir historial de chats' : 'Abrir historial de chats')}
                      title={isSidebarOpen ? (isGl ? 'Ocultar historial' : 'Ocultar historial') : (isGl ? 'Historial de chats' : 'Historial de chats')}
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <PanelLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {!isSidebarOpen ? (
                      <button
                        type="button"
                        onClick={resetConversation}
                        disabled={isLoading || isConfirmingBatch}
                        aria-label={isGl ? 'Novo chat' : 'Nuevo chat'}
                        title={isGl ? 'Novo chat' : 'Nuevo chat'}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                      >
                        <SquarePen className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                    <div className="min-w-0">
                      <h3 id="gandeo-assistant-title" className="truncate text-sm font-bold text-foreground sm:text-base">
                        {farmName ? `${labels.title} · ${farmName}` : labels.title}
                      </h3>
                      {farmLocation ? (
                        <p className="truncate text-[11px] text-muted-foreground">{farmLocation}</p>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary md:h-11 md:w-11">
                      <GandinoIcon size={28} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h3 id="gandeo-assistant-title" className="truncate font-bold md:text-lg">
                        {labels.title}
                      </h3>
                    </div>
                  </>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {isWorkspace ? (
                  <>
                    {hasConversation ? (
                      <button
                        type="button"
                        onClick={resetConversation}
                        disabled={isLoading || isConfirmingBatch}
                        title={isGl ? 'Nova conversa' : 'Nueva conversación'}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">{isGl ? 'Nova' : 'Nueva'}</span>
                      </button>
                    ) : null}
                    {onSwitchToAdvanced ? (
                      <button
                        type="button"
                        onClick={onSwitchToAdvanced}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted sm:hidden"
                      >
                        <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isGl ? 'Avanzado' : 'Avanzado'}</span>
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    <button ref={expandButtonRef} type="button" aria-label={isExpanded ? labels.collapseLabel : labels.expandLabel} title={isExpanded ? labels.collapseLabel : labels.expandLabel} aria-expanded={isExpanded} onClick={() => isExpanded ? collapseChat() : setIsExpanded(true)} className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
                      {isExpanded ? <Minimize2 className="size-4" aria-hidden="true" /> : <Maximize2 className="size-4" aria-hidden="true" />}
                    </button>
                    <button
                      type="button"
                      aria-label={labels.closeLabel}
                      onClick={closeChat}
                      className="grid h-11 w-11 place-items-center rounded-full hover:bg-muted"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Messages */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              {isWorkspace && !hasConversation ? (
                <div className="mx-auto flex max-w-3xl flex-col items-center py-4 text-center sm:py-8">
                  <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-primary/15 text-primary shadow-sm">
                    <GandinoIcon size={40} aria-hidden="true" />
                  </div>
                  <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                    {isGl ? 'En que che axudo hoxe coa túa gandería?' : '¿En qué te ayudo hoy con tu ganadería?'}
                  </h1>
                  <p className="mt-2 max-w-xl text-sm text-muted-foreground sm:text-base">
                    {isGl
                      ? 'Pídeme gráficas, táboas, resumos ou dítame calquera parto, pesada, tratamento ou gasto. Sempre revisarás antes de gardar.'
                      : 'Pídeme gráficas, tablas, resúmenes o díctame cualquier parto, pesada, tratamiento o gasto. Siempre revisarás antes de guardar.'}
                  </p>
                  <div className="mt-6 grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
                    {quickPrompts.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.title}
                          type="button"
                          disabled={isLoading || needsKey || !isOnline}
                          onClick={() => void sendMessage(item.prompt)}
                          className="group flex items-start gap-3 rounded-2xl border border-border bg-background/80 p-3.5 text-left transition-all hover:border-primary/45 hover:bg-primary/5 disabled:opacity-50"
                        >
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-foreground">{item.title}</span>
                            <span className="mt-0.5 block text-xs text-muted-foreground">{item.subtitle}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
              {selectedDrafts.size > 0 ? <div className="mx-auto max-w-3xl rounded-xl border border-primary/30 bg-primary/5 p-3">
                <button type="button" onClick={() => void confirmSelectedDrafts()} disabled={isConfirmingBatch} className="min-h-11 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{isConfirmingBatch ? labels.actions.saving : `${labels.actions.confirmSelected} (${selectedDrafts.size})`}</button>
              </div> : null}
              {batchMessage ? <p role="status" className="mx-auto max-w-3xl text-sm text-muted-foreground">{batchMessage}</p> : null}
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`mx-auto w-full max-w-3xl flex flex-col gap-2 ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  {m.role === 'user' ? (
                    m.content ? (
                      <div className="max-w-[82%] rounded-3xl rounded-tr-md bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground whitespace-pre-wrap md:text-[15px]">
                        {m.content}
                      </div>
                    ) : null
                  ) : (
                    <div className={`w-full ${isWorkspace ? 'flex items-start gap-3' : 'flex flex-col gap-2'}`}>
                      {isWorkspace ? (
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-primary/10 text-primary">
                          <GandinoIcon size={20} aria-hidden="true" />
                        </div>
                      ) : null}
                      <div className="min-w-0 flex-1 space-y-2.5">
                        {m.content ? (
                          <div
                            className={
                              isWorkspace
                                ? `text-sm leading-7 text-foreground md:text-[15px] ${m.isError ? 'rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-destructive' : ''}`
                                : `max-w-[90%] rounded-2xl rounded-tl-sm border px-4 py-2.5 text-sm leading-relaxed md:text-[15px] ${m.isError ? 'border-destructive/30 bg-destructive/5 text-destructive' : 'border-border bg-muted/50 text-foreground'}`
                            }
                          >
                            <ReactMarkdown
                              components={{
                                a: ({ href, ...props }) => {
                                  let finalHref = href;
                                  if (finalHref?.startsWith('/')) {
                                    const stripped = stripLocaleFromPathname(finalHref);
                                    finalHref = localizePath(locale as Locale, stripped);
                                    return (
                                      <Link {...props} href={finalHref} className="font-semibold text-primary underline underline-offset-2 hover:opacity-80" />
                                    );
                                  }
                                  return (
                                    <a {...props} href={finalHref} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline underline-offset-2 hover:opacity-80" />
                                  );
                                },
                                p: ({ ...props }) => <p {...props} className="mb-2.5 last:mb-0" />,
                                ul: ({ ...props }) => <ul {...props} className="mb-2.5 list-disc space-y-1 pl-5 last:mb-0" />,
                                ol: ({ ...props }) => <ol {...props} className="mb-2.5 list-decimal space-y-1 pl-5 last:mb-0" />,
                                li: ({ ...props }) => <li {...props} className="leading-relaxed" />,
                                strong: ({ ...props }) => <strong {...props} className="font-semibold text-foreground" />,
                                code: ({ ...props }) => <code {...props} className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.88em] text-foreground" />,
                                blockquote: ({ ...props }) => <blockquote {...props} className="my-2 border-l-2 border-primary/40 pl-3 text-muted-foreground" />,
                              }}
                            >
                              {m.content}
                            </ReactMarkdown>
                          </div>
                        ) : null}
                        {m.visuals && m.visuals.length > 0 ? (
                          <div className="w-full min-w-0">
                            <GandeoBotVisuals visuals={m.visuals} locale={locale} compact={!isExpanded && !isWorkspace} />
                          </div>
                        ) : null}
                        {m.uploadedDocuments && m.uploadedDocuments.length > 0 ? (
                          <div className="grid gap-2 sm:grid-cols-2">
                            {m.uploadedDocuments.map((doc) => (
                              <Link
                                key={doc.id}
                                href={doc.href}
                                className="group flex items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-xs transition-colors hover:border-primary/50 hover:bg-primary/10"
                              >
                                <span className="flex min-w-0 items-center gap-2.5">
                                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                                    <FileText className="h-4 w-4" aria-hidden="true" />
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block truncate font-semibold text-foreground">{doc.title}</span>
                                    <span className="block truncate text-[11px] text-muted-foreground">
                                      {isGl ? 'Revisar e analizar con IA' : 'Revisar y analizar con IA'}
                                    </span>
                                  </span>
                                </span>
                                <ArrowUpRight className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
                              </Link>
                            ))}
                          </div>
                        ) : null}
                        {(m.content && !m.isError) || m.isError ? (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {m.content && !m.isError ? (
                              <button
                                type="button"
                                onClick={() => void copyMessage(i, m.content)}
                                className="inline-flex min-h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                              >
                                {copiedIndex === i ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                                    <span>{isGl ? 'Copiado' : 'Copiado'}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{isGl ? 'Copiar' : 'Copiar'}</span>
                                  </>
                                )}
                              </button>
                            ) : null}
                            {m.isError && m.retryPrompt ? (
                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => {
                                  const promptToRetry = m.retryPrompt!;
                                  setMessages((current) => current.filter((_, idx) => idx !== i && idx !== i - 1));
                                  void sendMessage(promptToRetry);
                                }}
                                className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                              >
                                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{isGl ? 'Tentar de novo' : 'Reintentar'}</span>
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )}
                  {m.actionDraft ? (
                    <div className="w-full rounded-2xl border border-primary/25 bg-primary/5 p-3 text-sm">
                      {m.actionDraft.id && m.actionDraftStatus === 'pending' ? <label className="mb-3 flex min-h-10 items-center gap-2 text-xs font-semibold">
                        <input type="checkbox" checked={selectedDrafts.has(m.actionDraft.id)} disabled={isConfirmingBatch} onChange={(event) => { const id = m.actionDraft?.id; if (!id) return; setSelectedDrafts((current) => { const next = new Set(current); if (event.target.checked) next.add(id); else next.delete(id); return next; }); }} />
                        {labels.actions.selectReviewed}
                      </label> : null}
                      <div className="flex items-start gap-2">
                        {m.actionDraftStatus === 'saved' ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-foreground">{labels.actions.title}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {m.actionDraftStatus === 'saved' ? labels.actions.saved
                              : m.actionDraftStatus === 'discarded' ? labels.actions.discarded
                                : m.actionDraftStatus === 'saving' ? labels.actions.saving
                                  : m.actionDraftStatus === 'permission_error' ? labels.actions.permissionError
                                    : m.actionDraftStatus === 'error' ? labels.actions.saveError
                                      : m.actionDraftStatus === 'unknown' ? labels.actions.checkBeforeRetry
                                      : labels.actions.reviewBeforeSaving}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 space-y-1.5 text-xs text-foreground">
                        {m.actionDraft.draft.type === 'birth' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.birth}:</span> {labels.actions.mother} {m.actionDraft.resolved.motherLabel ?? draft.motherReference} · {labels.actions.date} {getActionDate(draft)}{draft.birthTime ? ` · ${labels.actions.time} ${draft.birthTime}` : ''}</p>
                            <p><span className="font-semibold">{labels.actions.sire}:</span> {m.actionDraft.resolved.sireLabel ?? labels.actions.sire}</p>
                            {draft.birthPlace ? <p><span className="font-semibold">{labels.actions.place}:</span> {draft.birthPlace}</p> : null}
                            <p>{labels.actions.difficulty}: {labels.actions.difficultyValues[draft.deliveryDifficulty]} · {labels.actions.intervention}: {labels.actions.interventionValues[draft.deliveryIntervention]} · {labels.actions.veterinarian}: {draft.veterinarianAttended ? labels.actions.yes : labels.actions.no}</p>
                            {draft.assistedBy ? <p>{labels.actions.assistedBy}: {draft.assistedBy}</p> : null}
                            {draft.complications ? <p>{labels.actions.complications}: {draft.complications}</p> : null}
                            <p className="font-semibold">{labels.actions.calves}:</p>
                            {draft.calves.map((calf, calfIndex) => <p key={calfIndex} className="pl-2">
                              {calf.earTag ? `${labels.actions.tag}: ${calf.earTag}` : labels.actions.pendingTag} · {labels.actions.sex}: {labels.actions.sexValues[calf.sex]} · {labels.actions.outcome}: {labels.actions.outcomeValues[calf.outcome]}
                              {calf.weightKg != null ? ` · ${labels.actions.weightKg}: ${calf.weightKg} kg` : ''}
                              {calf.sucklingStatus ? ` · ${labels.actions.suckling}: ${labels.actions.sucklingValues[calf.sucklingStatus]}` : ''}
                              {calf.name ? ` · ${labels.actions.name}: ${calf.name}` : ''}
                              {calf.notes ? ` · ${labels.actions.calfNotes}: ${calf.notes}` : ''}
                            </p>)}
                            {draft.notes ? <p>{labels.actions.notes}: {draft.notes}</p> : null}
                          </>;
                        })() : m.actionDraft.draft.type === 'weight' ? <>
                          <p><span className="font-semibold">{labels.actions.weight}:</span> {labels.actions.animal} {m.actionDraft.resolved.animalLabel ?? m.actionDraft.draft.animalReference} · {labels.actions.date} {getActionDate(m.actionDraft.draft)} · {labels.actions.weightKg} {m.actionDraft.draft.weightKg} kg</p>
                          {m.actionDraft.draft.notes ? <p>{labels.actions.notes}: {m.actionDraft.draft.notes}</p> : null}
                        </> : m.actionDraft.draft.type === 'animal_create' ? (() => {
                          const draft = m.actionDraft.draft;
                          const fieldLabels = labels.actions.animalCreateFields;
                          return <>
                            <p><span className="font-semibold">{labels.actions.animalCreate}:</span> {labels.actions.tag} {draft.earTag} · {labels.actions.sex} {labels.actions.sexValues[draft.sex]}</p>
                            {draft.name ? <p>{labels.actions.name}: {draft.name}</p> : null}
                            {draft.breed ? <p>{fieldLabels.breed}: {draft.breed}</p> : null}
                            {draft.birthDate ? <p>{fieldLabels.birthDate}: {draft.birthDate}</p> : null}
                            {draft.entryDate ? <p>{fieldLabels.entryDate}: {draft.entryDate}</p> : null}
                            {draft.origin ? <p>{fieldLabels.origin}: {draft.origin}</p> : null}
                            {draft.motherEarTag ? <p>{fieldLabels.motherEarTag}: {m.actionDraft.resolved.motherLabel ?? draft.motherEarTag}</p> : null}
                            {draft.notes ? <p>{labels.actions.notes}: {draft.notes}</p> : null}
                          </>;
                        })() : m.actionDraft.draft.type === 'treatment' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.treatment}:</span> {labels.actions.animal} {m.actionDraft.resolved.animalLabel ?? draft.animalReference} · {labels.actions.date} {draft.treatmentDate}</p>
                            <p>{labels.actions.treatmentTypeValues[draft.treatmentType]} · {labels.actions.description}: {draft.description}</p>
                            {m.actionDraft.resolved.medicationLabel ? <p>{labels.actions.medication}: {m.actionDraft.resolved.medicationLabel}</p> : null}
                            {draft.dosage ? <p>{labels.actions.dosage}: {draft.dosage}</p> : null}
                            {draft.administeredBy ? <p>{labels.actions.administeredBy}: {draft.administeredBy}</p> : null}
                            <p>{labels.actions.status}: {labels.actions.treatmentStatusValues[draft.status]}</p>
                            {draft.notes ? <p>{labels.actions.notes}: {draft.notes}</p> : null}
                          </>;
                        })() : m.actionDraft.draft.type === 'feed_movement' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.feedMovement}:</span> {m.actionDraft.resolved.productLabel ?? draft.productReference}</p>
                            <p>{labels.actions.movementTypeValues[draft.movementType]} · {labels.actions.quantity}: {draft.quantityKg} kg · {labels.actions.date} {draft.movementDate}</p>
                            {draft.unitCostEur != null ? <p>{labels.actions.unitCost}: {draft.unitCostEur} €/kg</p> : null}
                            {draft.notes ? <p>{labels.actions.notes}: {draft.notes}</p> : null}
                          </>;
                        })() : m.actionDraft.draft.type === 'lot_move' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <p><span className="font-semibold">{labels.actions.lotMove}:</span> {m.actionDraft.resolved.animalLabel ?? draft.animalReference} · {labels.actions.lot} {m.actionDraft.resolved.lotLabel ?? draft.lotReference}{draft.joinedAt ? ` · ${labels.actions.date} ${draft.joinedAt}` : ''}</p>;
                        })() : m.actionDraft.draft.type === 'animal_note' ? <>
                          <p><span className="font-semibold">{labels.actions.animalNote}:</span> {labels.actions.animal} {m.actionDraft.resolved.animalLabel ?? m.actionDraft.draft.animalReference} · {labels.actions.date} {getActionDate(m.actionDraft.draft)}</p>
                          <p>{labels.actions.note}: {m.actionDraft.draft.note}</p>
                        </> : m.actionDraft.draft.type === 'heat_detection' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <p><span className="font-semibold">{labels.actions.heatDetection}:</span> {m.actionDraft.resolved.animalLabel ?? draft.animalReference} · {labels.actions.date} {draft.detectionDate} · {labels.actions.intensityValues[draft.intensity]}{draft.method ? ` · ${labels.actions.methodValues[draft.method]}` : ''}{draft.notes ? ` · ${draft.notes}` : ''}</p>;
                        })() : m.actionDraft.draft.type === 'breeding' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.breeding}:</span> {m.actionDraft.resolved.animalLabel ?? draft.femaleReference} · {labels.actions.date} {draft.eventDate} · {labels.actions.methodValues[draft.method]}</p>
                            {m.actionDraft.resolved.sireLabel ? <p>{labels.actions.sire}: {m.actionDraft.resolved.sireLabel}</p> : null}
                            {draft.expectedBirthDate ? <p>{labels.actions.expectedBirthDate}: {draft.expectedBirthDate}</p> : null}
                            {draft.technician ? <p>{labels.actions.technician}: {draft.technician}</p> : null}
                            {draft.notes ? <p>{labels.actions.notes}: {draft.notes}</p> : null}
                          </>;
                        })() : m.actionDraft.draft.type === 'pregnancy_check' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.pregnancyCheck}:</span> {m.actionDraft.resolved.animalLabel ?? draft.animalReference} · {labels.actions.date} {draft.checkDate} · {labels.actions.resultValues[draft.result]}</p>
                            {draft.method ? <p>{labels.actions.methodValues[draft.method]}</p> : null}
                            {draft.expectedBirthDate ? <p>{labels.actions.expectedBirthDate}: {draft.expectedBirthDate}</p> : null}
                            {draft.notes ? <p>{labels.actions.notes}: {draft.notes}</p> : null}
                          </>;
                        })() : m.actionDraft.draft.type === 'gestation_event' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.gestationEvent}:</span> {m.actionDraft.resolved.animalLabel ?? draft.animalReference} · {labels.actions.gestationEventTypeValues[draft.eventType]} · {labels.actions.date} {draft.eventDate}</p>
                            {draft.outcome ? <p>{labels.actions.status}: {labels.actions.gestationOutcomeValues[draft.outcome]}</p> : null}
                            {draft.details ? <p>{labels.actions.description}: {draft.details}</p> : null}
                            {draft.notes ? <p>{labels.actions.notes}: {draft.notes}</p> : null}
                          </>;
                        })() : m.actionDraft.draft.type === 'field_activity' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.activityTypeValues[draft.activityType]}:</span> {labels.actions.operationalUnit} {m.actionDraft.resolved.unitLabel ?? draft.operationalUnitReference} · {labels.actions.date} {draft.activityDate}</p>
                            {m.actionDraft.resolved.pastureLabel ? <p>{labels.actions.pasture}: {m.actionDraft.resolved.pastureLabel}</p> : null}
                            {m.actionDraft.resolved.sectorLabel ? <p>{labels.actions.sector}: {m.actionDraft.resolved.sectorLabel}</p> : null}
                            {m.actionDraft.resolved.lotLabel ? <p>{labels.actions.lot}: {m.actionDraft.resolved.lotLabel}</p> : null}
                            {draft.incidentCategory ? <p>{labels.actions.incidentCategoryValues[draft.incidentCategory]} · {labels.actions.priorityValues[draft.priority ?? 'medium']}</p> : null}
                            {draft.dueDate ? <p>{labels.actions.dueDate}: {draft.dueDate}{draft.createTask ? ` · ${labels.actions.createTask}` : ''}</p> : null}
                            {draft.areaHectares ? <p>{labels.actions.areaHectares}: {draft.areaHectares} ha</p> : null}
                            {draft.notes ? <p>{labels.actions.notes}: {draft.notes}</p> : null}
                          </>;
                        })() : m.actionDraft.draft.type === 'grazing_occupation' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <p><span className="font-semibold">Entrada de pastoreo:</span> {m.actionDraft.resolved.lotLabel ?? draft.lotReference} → {m.actionDraft.resolved.pastureLabel ?? draft.pastureReference} · {draft.startedAt}{m.actionDraft.resolved.sectorLabel ? ` · ${m.actionDraft.resolved.sectorLabel}` : ''}</p>;
                        })() : m.actionDraft.draft.type === 'pasture_status' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <p><span className="font-semibold">{labels.actions.pastureStatus}:</span> {m.actionDraft.resolved.pastureLabel ?? draft.pastureReference} · {labels.actions.pastureStatusValues[draft.pastureStatus]}</p>;
                        })() : m.actionDraft.draft.type === 'transaction_draft' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.transactionDraft}:</span> {labels.actions.transactionTypeValues[draft.transactionType]} · {labels.actions.date} {draft.transactionDate}</p>
                            <p>{draft.description} · {labels.actions.transactionCategoryValues[draft.category]} · {labels.actions.totalAmount}: {draft.totalAmount.toFixed(2)} €</p>
                            {draft.notes ? <p>{labels.actions.notes}: {draft.notes}</p> : null}
                            <p className="font-medium text-amber-700 dark:text-amber-300">{labels.actions.remainsDraft}</p>
                          </>;
                        })() : m.actionDraft.draft.type === 'lot_create' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.lotCreate}:</span> {draft.name}</p>
                            {draft.purpose ? <p>{labels.actions.purpose}: {labels.actions.purposeValues[draft.purpose]}</p> : null}
                            {draft.description ? <p>{labels.actions.description}: {draft.description}</p> : null}
                          </>;
                        })() : m.actionDraft.draft.type === 'pasture_create' ? (() => {
                          const draft = m.actionDraft.draft;
                          const pastureStatus = draft.pastureStatus === 'needs_work' ? labels.actions.pastureNeedsWork : draft.pastureStatus ? labels.actions.pastureStatusValues[draft.pastureStatus] : null;
                          return <>
                            <p><span className="font-semibold">{labels.actions.pastureCreate}:</span> {draft.name}</p>
                            {draft.areaHectares ? <p>{labels.actions.areaHectares}: {draft.areaHectares} ha</p> : null}
                            {pastureStatus ? <p>{labels.actions.pastureStatus}: {pastureStatus}</p> : null}
                            {draft.notes ? <p>{labels.actions.notes}: {draft.notes}</p> : null}
                          </>;
                        })() : m.actionDraft.draft.type === 'feed_product_create' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.feedProductCreate}:</span> {draft.name}{draft.category ? ` · ${labels.actions.feedCategoryValues[draft.category]}` : ''}</p>
                            {draft.supplierName ? <p>{labels.actions.supplier}: {draft.supplierName}</p> : null}
                            {draft.dailyConsumptionKg != null ? <p>{labels.actions.dailyConsumption}: {draft.dailyConsumptionKg} kg</p> : null}
                            {draft.notes ? <p>{labels.actions.notes}: {draft.notes}</p> : null}
                          </>;
                        })() : m.actionDraft.draft.type === 'contact_create' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.contactCreate}:</span> {draft.name} · {labels.actions.contactTypeValues[draft.contactType]}</p>
                            {draft.taxId ? <p>{labels.actions.contactFields.taxId}: {draft.taxId}</p> : null}
                            {draft.email ? <p>{labels.actions.contactFields.email}: {draft.email}</p> : null}
                            {draft.phone ? <p>{labels.actions.contactFields.phone}: {draft.phone}</p> : null}
                            {draft.notes ? <p>{labels.actions.notes}: {draft.notes}</p> : null}
                          </>;
                        })() : m.actionDraft.draft.type === 'contact_update' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.contactUpdate}:</span> {m.actionDraft.resolved.contactLabel ?? draft.contactReference}</p>
                            {Object.entries(draft.fields).map(([key, value]) => <p key={key}>{labels.actions.contactFields[key as keyof typeof labels.actions.contactFields]}: {value == null || value === '' ? labels.actions.clearValue : key === 'type' ? labels.actions.contactTypeValues[value as keyof typeof labels.actions.contactTypeValues] : String(value)}</p>)}
                          </>;
                        })() : m.actionDraft.draft.type === 'document_update' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.documentUpdate}:</span> {m.actionDraft.resolved.documentLabel ?? draft.documentReference}</p>
                            {Object.entries(draft.fields).map(([key, value]) => <p key={key}>{labels.actions.documentFields[key as keyof typeof labels.actions.documentFields]}: {value == null || value === '' ? labels.actions.clearValue : key === 'totalAmount' ? `${value} €` : String(value)}</p>)}
                          </>;
                        })() : m.actionDraft.draft.type === 'animal_parent_update' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <p><span className="font-semibold">{labels.actions.animalParentUpdate}:</span> {m.actionDraft.resolved.animalLabel ?? draft.animalReference} · {labels.actions.parentRelationshipValues[draft.relationship]} → {draft.parentReference ? m.actionDraft.resolved.parentLabel ?? draft.parentReference : labels.actions.clearValue}</p>;
                        })() : m.actionDraft.draft.type === 'feed_plan_create' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <p><span className="font-semibold">{labels.actions.feedPlanCreate}:</span> {draft.name} · {labels.actions.feedStageValues[draft.stage]}{draft.notes ? ` · ${draft.notes}` : ''}</p>;
                        })() : m.actionDraft.draft.type === 'feed_plan_line_add' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <>
                            <p><span className="font-semibold">{labels.actions.feedPlanLineAdd}:</span> {m.actionDraft.resolved.feedPlanLabel ?? draft.planReference} · {m.actionDraft.resolved.productLabel ?? draft.productReference}</p>
                            {draft.quantityKgPerDay != null ? <p>{labels.actions.quantityPerDay}: {draft.quantityKgPerDay} {labels.actions.quantityUnitValues[draft.quantityUnit ?? 'kg']}</p> : null}
                            {draft.frequency ? <p>{labels.actions.frequencyValues[draft.frequency]} · {labels.actions.quantityScopeValues[draft.quantityScope ?? 'animal']}</p> : null}
                            {draft.schedule ? <p>{draft.schedule}</p> : null}
                            {draft.notes ? <p>{labels.actions.notes}: {draft.notes}</p> : null}
                          </>;
                        })() : m.actionDraft.draft.type === 'feed_plan_assign' ? (() => {
                          const draft = m.actionDraft.draft;
                          const targetLabel = draft.target.kind === 'animal' ? m.actionDraft.resolved.animalLabel ?? draft.target.reference : m.actionDraft.resolved.lotLabel ?? draft.target.reference;
                          return <p><span className="font-semibold">{labels.actions.feedPlanAssign}:</span> {m.actionDraft.resolved.feedPlanLabel ?? draft.planReference} → {labels.actions.targetKindValues[draft.target.kind]} {targetLabel} · {draft.startDate}{draft.endDate ? ` a ${draft.endDate}` : ''}{draft.replaceExisting ? ` · ${labels.actions.replaceExisting}` : ''}</p>;
                        })() : m.actionDraft.draft.type === 'animal_feed_record' ? (() => {
                          const draft = m.actionDraft.draft;
                          return <p><span className="font-semibold">{labels.actions.animalFeedRecord}:</span> {m.actionDraft.resolved.animalLabel ?? draft.animalReference} · {labels.actions.date} {draft.recordDate}{m.actionDraft.resolved.productLabel ? ` · ${m.actionDraft.resolved.productLabel}` : ''}{draft.quantityKg != null ? ` · ${draft.quantityKg} kg` : ''}{draft.notes ? ` · ${draft.notes}` : ''}</p>;
                        })() : (() => {
                          const draft = m.actionDraft.draft;
                          const fieldLabels = labels.actions.animalUpdateFields;
                          return <>
                            <p><span className="font-semibold">{labels.actions.animalUpdate}:</span> {m.actionDraft.resolved.animalLabel ?? draft.animalReference}</p>
                            {Object.entries(draft.fields).map(([key, value]) => {
                              const displayValue = value === null || value === ''
                                ? labels.actions.clearValue
                                : key === 'sex'
                                  ? labels.actions.sexValues[value as keyof typeof labels.actions.sexValues]
                                  : key === 'ixpStatus'
                                    ? labels.actions.ixpStatusValues[value as keyof typeof labels.actions.ixpStatusValues]
                                    : String(value);
                              return <p key={key}>{fieldLabels[key as keyof typeof fieldLabels] ?? key}: {displayValue}</p>;
                            })}
                          </>;
                        })()}
                      </div>
                      {m.actionDraftStatus !== 'saved' && m.actionDraftStatus !== 'discarded' && m.actionDraftStatus !== 'unknown' ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button type="button" onClick={() => void confirmActionDraft(i)} disabled={isLoading || voiceBusy || isConfirmingBatch || m.actionDraftStatus === 'saving'} className="min-h-10 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50">
                            {m.actionDraftStatus === 'saving' ? labels.actions.saving : labels.actions.confirm}
                          </button>
                          <button type="button" onClick={() => void discardActionDraft(i)} disabled={isLoading || voiceBusy || isConfirmingBatch || m.actionDraftStatus === 'saving'} className="min-h-10 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground disabled:opacity-50">
                            {labels.actions.discard}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))}


              {isLoading && (
                <div className="flex justify-start">
                  <div
                    className="flex items-center gap-3 rounded-2xl rounded-tl-sm border border-border bg-muted/50 px-4 py-3"
                    aria-live="polite"
                  >
                    <GandeoThinkingOrb
                      state="composing"
                      size="compact"
                      decorative
                    />
                    <span className="text-sm font-medium text-primary">
                      {labels.thinking}
                    </span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className={`shrink-0 ${isWorkspace ? 'bg-gradient-to-t from-background via-background/95 to-transparent px-3 pb-3 pt-2 sm:px-6 sm:pb-4' : 'border-t border-border p-3 sm:px-6 sm:py-4'}`}>
              {!isOnline ? (
                <p role="status" aria-live="polite" className="mx-auto mb-3 max-w-3xl rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-xs font-medium text-primary">
                  {labels.offlineMessage}
                </p>
              ) : null}
              {!profile && provider !== 'gandeo' ? (
                <fieldset disabled={isLoading} className="mx-auto mb-3 max-w-3xl space-y-2 rounded-2xl border border-border bg-muted/40 p-3 text-xs">
                  {provider !== 'codex' ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {provider === 'openai' ? 'OpenAI API' : provider === 'anthropic' ? 'Claude API' : 'Gemini API'}
                      </span>
                      <a
                        className="font-semibold text-primary underline"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={provider === 'openai' ? 'https://platform.openai.com/api-keys' : provider === 'anthropic' ? 'https://console.anthropic.com/settings/keys' : 'https://aistudio.google.com/apikey'}
                      >
                        {isGl ? 'Obter clave do provedor' : 'Obtener clave del proveedor'}
                      </a>
                    </div>
                  ) : null}
                  {provider !== 'codex' ? (
                    <input
                      type="password"
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={512}
                      aria-label="Clave API"
                      placeholder="Clave API"
                      value={apiKey}
                      className="min-h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                      onChange={(event) => { setApiKey(event.target.value.trim()); setConsent(false); }}
                    />
                  ) : null}
                  <label className="flex items-start gap-2 leading-5 text-muted-foreground">
                    <input type="checkbox" className="mt-1 shrink-0 accent-primary" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                    <span>
                      {provider === 'codex' ? (isGl
                        ? 'Autorizo enviar o historial e o contexto da explotación a OpenAI coa miña sesión de Codex CLI.'
                        : 'Autorizo enviar el historial y el contexto de la explotación a OpenAI con mi sesión de Codex CLI.') : isGl
                        ? 'Autorizo enviar o historial e datos da explotación ao provedor. A API pode ter custo. A clave pasa por Gandeo e bórrase ao pechar o chat.'
                        : 'Autorizo enviar el historial y datos de la explotación al proveedor. La API puede tener coste. La clave pasa por Gandeo y se borra al cerrar el chat.'}
                    </span>
                  </label>
                </fieldset>
              ) : null}
              {attachmentError ? (
                <p role="alert" className="mx-auto mb-2 max-w-3xl rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs font-medium text-destructive">
                  {attachmentError}
                </p>
              ) : null}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPTED_CHAT_FILES}
                className="sr-only"
                onChange={(event) => {
                  if (event.target.files?.length) addFilesToAttachments(event.target.files);
                  event.target.value = '';
                }}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(event) => {
                  if (event.target.files?.length) addFilesToAttachments(event.target.files);
                  event.target.value = '';
                }}
              />
              <form
                data-action-feedback="off"
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className={`gandeo-assistant-composer relative mx-auto flex max-w-3xl flex-col rounded-3xl border bg-background px-3 pb-2 pt-2 shadow-sm transition-all duration-200 ${
                  isDraggingFiles
                    ? 'border-dashed border-primary bg-primary/[0.06] ring-4 ring-primary/15'
                    : 'border-input focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/10'
                }`}
              >
                {isDraggingFiles ? (
                  <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-1.5 rounded-3xl border-2 border-dashed border-primary/70 bg-background/85 backdrop-blur-sm">
                    <Paperclip className="h-5 w-5 text-primary" aria-hidden="true" />
                    <p className="text-sm font-semibold text-primary">
                      {isGl ? 'Solta os arquivos aquí' : 'Suelta los archivos aquí'}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {isGl ? 'Facturas, guías, PDF, fotos ou Excel (máx. 10 MB)' : 'Facturas, guías, PDF, fotos o Excel (máx. 10 MB)'}
                    </p>
                  </div>
                ) : null}
                {attachments.length > 0 ? (
                  <div className="mb-2 flex flex-wrap gap-2 px-1 pt-1">
                    {attachments.map((item) => (
                      <div
                        key={item.id}
                        className="group relative flex max-w-[220px] items-center gap-2 rounded-2xl border border-border bg-muted/45 py-1.5 pl-2 pr-7 text-xs"
                      >
                        {item.previewUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.previewUrl}
                            alt={item.file.name}
                            className="h-8 w-8 shrink-0 rounded-lg object-cover"
                          />
                        ) : (
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <FileText className="h-4 w-4" aria-hidden="true" />
                          </span>
                        )}
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-foreground">{item.file.name}</span>
                          <span className="block text-[10px] text-muted-foreground">{formatAttachmentBytes(item.file.size)}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => removeAttachment(item.id)}
                          aria-label={isGl ? `Quitar ${item.file.name}` : `Quitar ${item.file.name}`}
                          className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
                <textarea
                  ref={inputRef}
                  rows={1}
                  aria-label={labels.placeholder}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onPaste={handleComposerPaste}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void sendMessage(); } }}
                  placeholder={labels.placeholder}
                  className="min-h-10 w-full resize-none bg-transparent px-2 py-1.5 text-sm leading-6 outline-none md:text-[15px]"
                  disabled={isLoading || voiceBusy || isConfirmingBatch || !isOnline}
                />
                <div className="mt-1 flex items-center justify-between gap-2">
                  <div ref={attachMenuRef} className="relative">
                    <button
                      type="button"
                      disabled={isLoading || isConfirmingBatch || !isOnline}
                      aria-haspopup="menu"
                      aria-expanded={isAttachMenuOpen}
                      aria-label={isGl ? 'Anexar documento ou foto' : 'Adjuntar documento o foto'}
                      title={isGl ? 'Subir documento ou foto' : 'Subir documento o foto'}
                      onClick={() => setIsAttachMenuOpen((open) => !open)}
                      className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                    >
                      <Plus className={`h-5 w-5 transition-transform duration-150 ${isAttachMenuOpen ? 'rotate-45 text-primary' : ''}`} aria-hidden="true" />
                    </button>
                    {isAttachMenuOpen ? (
                      <div
                        role="menu"
                        aria-label={isGl ? 'Anexar arquivos' : 'Adjuntar archivos'}
                        className="absolute bottom-full left-0 z-30 mb-2 w-60 rounded-2xl border border-border bg-card p-1.5 shadow-xl"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsAttachMenuOpen(false);
                            fileInputRef.current?.click();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-foreground transition-colors hover:bg-muted"
                        >
                          <Paperclip className="h-4 w-4 text-primary" aria-hidden="true" />
                          <span>{isGl ? 'Subir arquivo (PDF, foto, Excel…)' : 'Subir archivo (PDF, foto, Excel…)'}</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsAttachMenuOpen(false);
                            cameraInputRef.current?.click();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-foreground transition-colors hover:bg-muted"
                        >
                          <Camera className="h-4 w-4 text-primary" aria-hidden="true" />
                          <span>{isGl ? 'Facer foto coa cámara' : 'Hacer foto con cámara'}</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div ref={providerMenuRef} className="relative">
                    {profile ? (
                      <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border/70 bg-muted/50 px-2.5 text-xs font-medium text-muted-foreground">
                        <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        <span className="max-w-[140px] truncate">{profile.model || profile.provider}</span>
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isLoading}
                          aria-haspopup="listbox"
                          aria-expanded={isProviderMenuOpen}
                          aria-label={isGl ? 'Seleccionar IA do chat' : 'Seleccionar IA del chat'}
                          onClick={() => setIsProviderMenuOpen((open) => !open)}
                          className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border/80 bg-muted/45 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>
                            {provider === 'gandeo' ? 'Gandiño'
                              : provider === 'codex' ? 'Codex'
                                : provider === 'openai' ? 'OpenAI'
                                  : provider === 'anthropic' ? 'Claude'
                                    : 'Gemini'}
                          </span>
                          <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${isProviderMenuOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                        </button>
                        {isProviderMenuOpen ? (
                          <div
                            role="listbox"
                            aria-label={isGl ? 'Modelos de IA' : 'Modelos de IA'}
                            className="absolute bottom-full right-0 z-30 mb-2 w-60 rounded-2xl border border-border bg-card p-1.5 shadow-xl"
                          >
                            {(localInstallation
                              ? [
                                  { id: 'codex', label: 'Codex · ChatGPT', desc: isGl ? 'Sesión local de Codex CLI' : 'Sesión local de Codex CLI' },
                                  { id: 'openai', label: 'OpenAI · API', desc: isGl ? 'Coa túa propia clave API' : 'Con tu propia clave API' },
                                  { id: 'anthropic', label: 'Claude · API', desc: isGl ? 'Coa túa propia clave API' : 'Con tu propia clave API' },
                                  { id: 'gemini', label: 'Gemini · API', desc: isGl ? 'Coa túa propia clave API' : 'Con tu propia clave API' },
                                ]
                              : [
                                  { id: 'gandeo', label: 'Gandiño · Gandeo Cloud', desc: isGl ? 'IA integrada da túa subscrición' : 'IA integrada de tu suscripción' },
                                ]
                            ).map((option) => {
                              const selected = provider === option.id;
                              return (
                                <button
                                  key={option.id}
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  onClick={() => {
                                    if (!selected) {
                                      forgetKey();
                                      setProvider(option.id);
                                    }
                                    setIsProviderMenuOpen(false);
                                  }}
                                  className={`flex w-full items-start justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors ${selected ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-muted'}`}
                                >
                                  <span className="min-w-0">
                                    <span className="block text-xs font-semibold">{option.label}</span>
                                    <span className="block text-[11px] text-muted-foreground">{option.desc}</span>
                                  </span>
                                  {selected ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
                                </button>
                              );
                            })}
                            {!localInstallation ? (
                              <p className="mt-1 border-t border-border/70 px-3 pt-2 pb-1 text-[11px] leading-4 text-muted-foreground">
                                {isGl
                                  ? 'Modelos locais (Ollama, LM Studio) e APIs propias dispoñibles en Gandeo Local.'
                                  : 'Modelos locales (Ollama, LM Studio) y APIs propias disponibles en Gandeo Local.'}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </>
                    )}
                    </div>
                    {farmId ? <GandinoVoiceCapture farmId={farmId} locale={locale} labels={labels.voice} disabled={isLoading || isConfirmingBatch || !isOnline} onBusyChange={handleVoiceBusyChange} onTranscription={(text) => setInput(voiceInputBaseRef.current ? `${voiceInputBaseRef.current} ${text}` : text)} /> : null}
                    {isLoading ? (
                      <button
                        type="button"
                        onClick={stopGeneration}
                        aria-label={isGl ? 'Deter resposta' : 'Detener respuesta'}
                        title={isGl ? 'Deter resposta' : 'Detener respuesta'}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-foreground transition-colors hover:bg-muted/80"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        aria-label={labels.sendLabel}
                        disabled={needsKey || (!input.trim() && attachments.length === 0) || voiceBusy || isConfirmingBatch || !isOnline}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </form>
            </div>
    </>
  );

  return (
    <>
      {isWorkspace ? (
        <main
          onDragEnter={handleWorkspaceDragEnter}
          onDragOver={handleWorkspaceDragOver}
          onDragLeave={handleWorkspaceDragLeave}
          onDrop={handleWorkspaceDrop}
          className="flex h-[calc(100dvh-var(--dashboard-header-height))] w-full overflow-hidden bg-background"
        >
          <GandinoChatSidebar
            conversations={conversations}
            activeConversationId={activeConversationId}
            loading={conversationsLoading}
            isOpen={isSidebarOpen}
            isGl={isGl}
            onNewChat={() => {
              resetConversation();
              if (typeof window !== 'undefined' && window.innerWidth < 768) {
                setIsSidebarOpen(false);
              }
            }}
            onSelectConversation={(id) => void selectConversation(id)}
            onDeleteConversation={(id) => void deleteConversation(id)}
            onClose={() => setIsSidebarOpen(false)}
          />
          <div
            id="gandeo-assistant-panel"
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background"
          >
            {chatInner}
          </div>
        </main>
      ) : (
        <>
          <div className="fixed bottom-[var(--dashboard-assistant-bottom)] right-8 z-[70] hidden md:block">
            <button
              data-dashboard-tour-target="gandino"
              type="button"
              aria-label={isOpen ? labels.closeLabel : labels.openLabel}
              aria-expanded={isOpen}
              aria-controls="gandeo-assistant-panel"
              onClick={() => isOpen ? closeChat() : setIsOpen(true)}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_30px_rgb(0,0,0,0.2)] transition-transform hover:scale-105 active:scale-95"
            >
              {isOpen ? (
                <X className="h-6 w-6" aria-hidden="true" />
              ) : (
                <GandinoIcon size={42} variant="on-primary" aria-hidden="true" />
              )}
            </button>
          </div>

          <ModalPortal lockScroll={false}>
          <LiquidReveal
            visible={isOpen}
            animateOnMount
            motionPreset="spring"
            className={isExpanded ? 'fixed inset-0 z-[90] bg-background p-0 md:p-4' : 'fixed bottom-[var(--dashboard-assistant-panel-bottom)] right-4 z-[70] md:right-8'}
          >
            <div
              ref={panelFrameRef}
              role={isExpanded ? 'dialog' : undefined}
              aria-modal={isExpanded || undefined}
              aria-labelledby={isExpanded ? 'gandeo-assistant-title' : undefined}
              onKeyDown={handlePanelKeyDown}
              data-expanded={isExpanded}
              className={`gandeo-assistant-panel-frame relative ${isExpanded ? 'gandeo-assistant-panel-expanded' : ''}`}
              style={!isExpanded && isDesktop && panelSize ? { width: panelSize.width, height: panelSize.height } : undefined}
            >
            <LiquidSurface id="gandeo-assistant-panel" className={`gandeo-chat-surface flex h-full min-h-0 w-full flex-col overflow-hidden border-border shadow-[0_8px_30px_rgb(0,0,0,0.12)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.4)] ${isExpanded ? 'rounded-none md:rounded-[2rem]' : 'rounded-[2rem]'}`}>
              {chatInner}
            </LiquidSurface>
            {!isExpanded ? <>
            <button type="button" className="gandeo-assistant-resize-handle gandeo-assistant-resize-handle--top" aria-label={labels.resizeHeightLabel} title={labels.resizeHeightLabel} onPointerDown={(event) => startPanelResize('top', event)} onKeyDown={(event) => resizePanelWithKeyboard('top', event)} />
            <button type="button" className="gandeo-assistant-resize-handle gandeo-assistant-resize-handle--left" aria-label={labels.resizeWidthLabel} title={labels.resizeWidthLabel} onPointerDown={(event) => startPanelResize('left', event)} onKeyDown={(event) => resizePanelWithKeyboard('left', event)} />
            <button type="button" className="gandeo-assistant-resize-handle gandeo-assistant-resize-handle--corner" aria-label={labels.resizeLabel} title={labels.resizeLabel} onPointerDown={(event) => startPanelResize('corner', event)} onKeyDown={(event) => resizePanelWithKeyboard('corner', event)}><Grip className="h-4 w-4" aria-hidden="true" /></button>
            </> : null}
            </div>
          </LiquidReveal>
          </ModalPortal>
        </>
      )}

    </>
  );
}
