'use client';

import { ModalPortal } from '@/components/ui/ModalPortal';
import { LocalAssistantGate, type Profile } from './LocalAssistant';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { GandinoVoiceCapture, type GandinoVoiceLabels } from '@/components/dashboard/GandinoVoiceCapture';
import { useState, useRef, useEffect } from 'react';
import { useReducedMotion } from '@/lib/ui/use-reduced-motion';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Grip, Maximize2, Minimize2, Send, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import Link from 'next/link';
import { localizePath, stripLocaleFromPathname } from '@/lib/i18n/navigation';
import type { Locale } from '@/lib/i18n/config';
import { GandeoThinkingOrb } from '@/components/ui/GandeoThinkingOrb';
import { GandinoIcon } from '@/components/icons/GandinoIcon';
import { LiquidReveal, LiquidSurface } from '@/components/ui/liquid';
import { confirmGandeoActionDraft, discardGandeoActionDraft } from '@/app/dashboard/gandeo-actions';
import { gandeoBotActionDraftSchema, type GandeoBotActionDraftDisplay } from '@/lib/ai/gandeo-bot-actions';

type Message = {
  role: 'user' | 'assistant';
  content: string;
  actionDraft?: GandeoBotActionDraftDisplay;
  actionDraftStatus?: 'pending' | 'saving' | 'saved' | 'discarded' | 'error' | 'permission_error' | 'unknown';
};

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
  locale: string;
  initiallyOpen?: boolean;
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

export function GandeoBotWidget(props: GandeoBotWidgetProps) {
  if (process.env.NEXT_PUBLIC_GANDEO_DESKTOP === '1' && props.farmId) {
    return <LocalAssistantGate key={props.farmId} farmId={props.farmId} locale={props.locale === 'gl' ? 'gl' : 'es'} openLabel={props.labels.openLabel} initiallyOpen={props.initiallyOpen}>
      {profile => <FarmGandeoBotWidget key={profile.revision} {...props} profile={profile} />}
    </LocalAssistantGate>;
  }
  return <FarmGandeoBotWidget key={`${props.farmId ?? 'none'}:${props.locale}`} {...props} />;
}

function FarmGandeoBotWidget({ farmId, locale, labels, initiallyOpen = false, profile }: GandeoBotWidgetProps & {profile?: Profile}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(initiallyOpen);
  const [isExpanded, setIsExpanded] = useState(false);
  const reducedMotion = useReducedMotion();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const voiceInputBaseRef = useRef('');
  const [isDesktop, setIsDesktop] = useState(false);
  const [panelSize, setPanelSize] = useState<AssistantPanelSize | null>(null);
  const panelFrameRef = useRef<HTMLDivElement>(null);
  const stopResizeRef = useRef<(() => void) | null>(null);
  const [messages, setMessages] = useState<Message[]>(() => [
    { role: 'assistant', content: labels.greeting },
  ]);
  const [input, setInput] = useState('');
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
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
  const [apiKey, setApiKey] = useState('');
  const [consent, setConsent] = useState(false);
  const needsKey = !profile && provider !== 'gandeo' && (!consent || (provider !== 'codex' && !/^[!-~]{12,512}$/.test(apiKey)));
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
  const sendMessage = async () => {
    if (needsKey || !input.trim() || !farmId || isLoading || voiceBusy || batchInFlightRef.current || confirmingDraftsRef.current.size) return;

    const userMsg = input.trim();
    setInput('');
    const newMessages: Message[] = [...messages, { role: 'user', content: userMsg }];
    setMessages(newMessages);

    if (!isOnline) {
      setMessages([...newMessages, { role: 'assistant', content: labels.offlineMessage }]);
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          farmId,
          locale,
          revision: profile?.revision,
          personal: profile || provider === 'gandeo' ? undefined : { provider, key: apiKey, consent },
          messages: newMessages.filter((message) => message.content.trim()).slice(-30).map(m => ({ role: m.role, content: m.content })),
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
          },
        ]);
        return;
      }

      const assistantContent = getChatApiMessage(data, labels.invalidResponse);

      const drafts = (Array.isArray(data.actionDrafts) ? data.actionDrafts : [data.actionDraft])
        .map(getActionDraftDisplay).filter((draft): draft is GandeoBotActionDraftDisplay => Boolean(draft?.id));
      setMessages([
        ...newMessages,
        ...(drafts.length ? drafts.map((actionDraft, index): Message => ({
          role: 'assistant', content: index === 0 ? assistantContent : '',
          actionDraft, actionDraftStatus: 'pending',
        })) : [{ role: 'assistant' as const, content: assistantContent }]),
      ]);
    } catch (error: unknown) {
      console.error(error);
      setMessages([
        ...newMessages,
        { role: 'assistant', content: isOnline ? labels.errorMessage : labels.offlineMessage },
      ]);
    } finally {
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

  return (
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
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-border bg-muted/30 px-5 py-4 backdrop-blur-md md:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/20 text-primary md:h-11 md:w-11">
                  <GandinoIcon size={28} aria-hidden="true" />
                </div>
                <h3 id="gandeo-assistant-title" className="font-bold md:text-lg">{labels.title}</h3>
              </div>
              <div className="flex items-center gap-1">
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
              </div>
            </div>

            {!profile && <fieldset disabled={isLoading} className="max-h-[36%] shrink-0 space-y-2 overflow-auto border-b border-border px-5 py-2 text-sm">
              <label className="flex items-center justify-between gap-2">
                IA {locale === 'gl' ? 'do chat' : 'del chat'}
                <SearchableSelect disabled={isLoading} className="min-h-9 rounded-lg border border-border bg-background px-2"
                  value={provider} onValueChange={(value) => { forgetKey(); setProvider(value); }}>
                  {localInstallation ? <option value="codex">Codex - ChatGPT</option> : <option value="gandeo">Gandiño - Gandeo</option>}
                  <option value="openai">OpenAI - API</option>
                  <option value="anthropic">Claude - API</option>
                  <option value="gemini">Gemini - API</option>
                </SearchableSelect>
              </label>
              {provider !== 'gandeo' && <>
                {provider !== 'codex' && <a className="underline" target="_blank" rel="noopener noreferrer" href={provider==='openai'?'https://platform.openai.com/api-keys':provider==='anthropic'?'https://console.anthropic.com/settings/keys':'https://aistudio.google.com/apikey'}>Obtener clave del proveedor</a>}
                {provider !== 'codex' && <input type="password" autoComplete="off" spellCheck={false} maxLength={512}
                  aria-label="Clave API" placeholder="Clave API" value={apiKey}
                  className="min-h-10 w-full rounded-lg border border-border bg-background px-3"
                  onChange={(event) => { setApiKey(event.target.value.trim()); setConsent(false); }} />}
                <label className="flex items-start gap-2 text-xs leading-5">
                  <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                  {provider === 'codex' ? (locale === 'gl'
                    ? 'Autorizo enviar o historial e o contexto da explotación a OpenAI coa miña sesión de Codex CLI.'
                    : 'Autorizo enviar el historial y el contexto de la explotación a OpenAI con mi sesión de Codex CLI.') : locale === 'gl'
                    ? 'Autorizo enviar o historial e datos da explotación ao provedor. A API pode ter custo. A clave pasa por Gandeo e bórrase ao pechar o chat.'
                    : 'Autorizo enviar el historial y datos de la explotación al proveedor. La API puede tener coste. La clave pasa por Gandeo y se borra al cerrar el chat.'}
                </label>
              </>}
            </fieldset>}

            {/* Messages */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 md:p-6">
              {selectedDrafts.size > 0 ? <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
                <button type="button" onClick={() => void confirmSelectedDrafts()} disabled={isConfirmingBatch} className="min-h-11 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{isConfirmingBatch ? labels.actions.saving : `${labels.actions.confirmSelected} (${selectedDrafts.size})`}</button>
              </div> : null}
              {batchMessage ? <p role="status" className="text-sm text-muted-foreground">{batchMessage}</p> : null}
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`mx-auto w-full max-w-3xl flex flex-col gap-2 ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  {m.content ? <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed md:text-[15px] ${
                      m.role === 'user'
                        ? 'bg-primary text-primary-foreground rounded-tr-sm whitespace-pre-wrap'
                        : 'bg-muted/50 text-foreground border border-border rounded-tl-sm'
                    }`}
                  >
                    {m.role === 'user' ? (
                      m.content
                    ) : (
                      <ReactMarkdown
                        components={{
                          a: ({ href, ...props }) => {
                            let finalHref = href;
                            if (finalHref?.startsWith('/')) {
                              const stripped = stripLocaleFromPathname(finalHref);
                              finalHref = localizePath(locale as Locale, stripped);
                              return (
                                <Link {...props} href={finalHref} className="text-primary font-semibold underline underline-offset-2 hover:opacity-80" />
                              );
                            }
                            return (
                              <a {...props} href={finalHref} target="_blank" rel="noopener noreferrer" className="text-primary font-semibold underline underline-offset-2 hover:opacity-80" />
                            );
                          },
                          p: ({ ...props }) => <p {...props} className="mb-2 last:mb-0" />,
                          ul: ({ ...props }) => <ul {...props} className="list-disc pl-4 mb-2 last:mb-0" />,
                          li: ({ ...props }) => <li {...props} className="mb-1 last:mb-0" />,
                        }}
                      >
                        {m.content}
                      </ReactMarkdown>
                    )}
                  </div> : null}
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
            <div className="shrink-0 border-t border-border p-4 md:px-6 md:py-5">
              {!isOnline ? (
                <p role="status" aria-live="polite" className="mb-3 rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-xs font-medium text-primary">
                  {labels.offlineMessage}
                </p>
              ) : null}
              <form
                data-action-feedback="off"
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage();
                }}
                className="gandeo-assistant-composer relative mx-auto flex max-w-3xl items-end gap-1 rounded-3xl border border-input bg-background p-2 shadow-sm focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/10"
              >
                <textarea
                  ref={inputRef}
                  rows={1}
                  aria-label={labels.placeholder}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void sendMessage(); } }}
                  placeholder={labels.placeholder}
                  className="min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 text-sm leading-6 outline-none md:text-[15px]"
                  disabled={isLoading || voiceBusy || isConfirmingBatch || !isOnline}
                />
                {farmId ? <GandinoVoiceCapture farmId={farmId} locale={locale} labels={labels.voice} disabled={isLoading || isConfirmingBatch || !isOnline} onBusyChange={handleVoiceBusyChange} onTranscription={(text) => setInput(voiceInputBaseRef.current ? `${voiceInputBaseRef.current} ${text}` : text)} /> : null}
                <button
                  type="submit"
                  aria-label={labels.sendLabel}
                  disabled={needsKey || !input.trim() || isLoading || voiceBusy || isConfirmingBatch || !isOnline}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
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
  );
}
