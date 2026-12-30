'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Mic, Square, X } from 'lucide-react';
import { GandeoThinkingOrb } from '@/components/ui/GandeoThinkingOrb';
import {
  createLiveTinyAsrSession,
  downsampleChunkTo16k,
  downsampleTo16k,
  preloadLocalWhisper,
  transcribePcmLocally,
  type LiveTinyAsrSession,
} from '@/lib/ai/local-whisper.client';
import { cleanVoiceTranscript, trimSilencePcm } from '@/lib/ai/voice-postprocess';

type BrowserSpeechRecognitionEvent = {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0?: { transcript?: string };
  }>;
};

type BrowserSpeechRecognitionErrorEvent = {
  error?: string;
};

type BrowserSpeechRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type BrowserSpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getNativeSpeechRecognitionCtor(): BrowserSpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: BrowserSpeechRecognitionCtor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export type GandinoVoiceLabels = {
  start: string; stop: string; transcribing: string; error: string; unsupported: string;
  recording: string; cancel: string; requesting: string; writing: string;
};
type VoiceState = 'idle' | 'requesting' | 'recording' | 'transcribing' | 'writing';

function formatVoiceError(error: unknown, locale: 'es' | 'gl', fallback: string): string {
  const msg = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? '');
  if (/NotAllowedError|PermissionDenied/i.test(msg)) {
    return locale === 'gl'
      ? 'Activa o permiso do micrófono no navegador.'
      : 'Activa el permiso del micrófono en el navegador.';
  }
  if (/NotFoundError/i.test(msg)) {
    return locale === 'gl'
      ? 'Non se detectou ningún micrófono.'
      : 'No se detectó ningún micrófono.';
  }
  if (/audio_too_short|empty/i.test(msg)) {
    return locale === 'gl'
      ? 'Non se escoitou voz. Fala un pouco máis alto e mantén 1-2 segundos.'
      : 'No se escuchó voz. Habla un poco más alto y mantén 1-2 segundos.';
  }
  const shortDetail = msg.replace(/^Error:\s*/i, '').trim().slice(0, 140);
  return shortDetail ? `${fallback} (${shortDetail})` : fallback;
}

export function GandinoVoiceCapture({ farmId, locale = 'es', disabled, labels, onTranscription, onBusyChange }: {
  farmId: string; locale?: string; disabled: boolean; labels: GandinoVoiceLabels;
  onTranscription: (text: string) => void; onBusyChange: (busy: boolean) => void;
}) {
  void farmId;
  const resolvedLocale: 'es' | 'gl' = locale === 'gl' ? 'gl' : 'es';
  const [state, setState] = useState<VoiceState>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const reducedMotion = useReducedMotion();
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const streamPendingChunksRef = useRef<Float32Array[]>([]);
  const streamPendingSamplesRef = useRef<number>(0);
  const liveTinySessionRef = useRef<LiveTinyAsrSession | null>(null);
  const liveTinyPreviewRef = useRef<string>('');
  const sampleRateRef = useRef<number>(48_000);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const cancelledRef = useRef(false);
  const requestRef = useRef<AbortController | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const nativeFinalTranscriptRef = useRef('');
  const nativeInterimTranscriptRef = useRef('');
  const usingNativeRef = useRef(false);
  const transcribedTextRef = useRef<string | null>(null);
  const callbacksRef = useRef({ onTranscription, onBusyChange });
  useEffect(() => { callbacksRef.current = { onTranscription, onBusyChange }; }, [onTranscription, onBusyChange]);

  function stopAudioGraph() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try { processorRef.current.disconnect(); } catch { /* ignore */ }
      processorRef.current = null;
    }
    if (sourceRef.current) {
      try { sourceRef.current.disconnect(); } catch { /* ignore */ }
      sourceRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
  }

  function stopNativeRecognition(abort = false) {
    const rec = recognitionRef.current;
    if (!rec) return;
    rec.onstart = null;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    recognitionRef.current = null;
    try {
      if (abort) rec.abort();
      else rec.stop();
    } catch {
      // Ignore already-stopped recognition errors.
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelledRef.current = true;
      requestRef.current?.abort();
      stopNativeRecognition(true);
      if (typingRef.current) clearTimeout(typingRef.current);
      stopAudioGraph();
      liveTinySessionRef.current?.cancel();
      liveTinySessionRef.current = null;
      pcmChunksRef.current = [];
      streamPendingChunksRef.current = [];
      streamPendingSamplesRef.current = 0;
      if (transcribedTextRef.current) callbacksRef.current.onTranscription(transcribedTextRef.current);
      callbacksRef.current.onBusyChange(false);
    };
  }, []);

  function finish() {
    inFlightRef.current = false;
    usingNativeRef.current = false;
    transcribedTextRef.current = null;
    if (mountedRef.current) {
      setState('idle');
      setDownloadProgress(null);
      callbacksRef.current.onBusyChange(false);
    }
  }

  function cancel() {
    cancelledRef.current = true;
    requestRef.current?.abort();
    stopNativeRecognition(true);
    stopAudioGraph();
    liveTinySessionRef.current?.cancel();
    liveTinySessionRef.current = null;
    liveTinyPreviewRef.current = '';
    pcmChunksRef.current = [];
    streamPendingChunksRef.current = [];
    streamPendingSamplesRef.current = 0;
    nativeFinalTranscriptRef.current = '';
    nativeInterimTranscriptRef.current = '';
    setMessage(null);
    setDownloadProgress(null);
    if (state === 'recording') finish();
  }

  function writeTranscription(text: string) {
    transcribedTextRef.current = text;
    setDownloadProgress(null);
    if (reducedMotion) {
      callbacksRef.current.onTranscription(text);
      finish();
      return;
    }
    setState('writing');
    const characters = Array.from(text);
    const step = Math.max(1, Math.ceil(characters.length / 60));
    let cursor = 0;
    function tick() {
      if (!mountedRef.current) return;
      cursor = Math.min(characters.length, cursor + step);
      callbacksRef.current.onTranscription(characters.slice(0, cursor).join(''));
      if (cursor === characters.length) finish();
      else typingRef.current = setTimeout(tick, 20);
    }
    tick();
  }

  async function stopAndTranscribe() {
    if (state !== 'recording') return;

    if (usingNativeRef.current) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      stopNativeRecognition(false);
      const combined = cleanVoiceTranscript(
        `${nativeFinalTranscriptRef.current} ${nativeInterimTranscriptRef.current}`,
      );
      nativeFinalTranscriptRef.current = '';
      nativeInterimTranscriptRef.current = '';
      if (!mountedRef.current || cancelledRef.current) {
        finish();
        return;
      }
      if (!combined) {
        setMessage(formatVoiceError(new Error('empty'), resolvedLocale, labels.error));
      } else {
        callbacksRef.current.onTranscription(combined);
      }
      finish();
      return;
    }

    stopAudioGraph();
    const chunks = pcmChunksRef.current;
    pcmChunksRef.current = [];
    const trailingStreamChunks = streamPendingChunksRef.current;
    streamPendingChunksRef.current = [];
    streamPendingSamplesRef.current = 0;
    const sampleRate = sampleRateRef.current;
    const liveSession = liveTinySessionRef.current;
    liveTinySessionRef.current = null;
    const hadLivePreview = Boolean(liveTinyPreviewRef.current);
    liveTinyPreviewRef.current = '';

    if (!mountedRef.current || cancelledRef.current) {
      liveSession?.cancel();
      finish();
      return;
    }

    setState('transcribing');
    setDownloadProgress(null);
    const controller = new AbortController();
    requestRef.current = controller;

    try {
      let text: string | null = null;
      if (liveSession) {
        if (trailingStreamChunks.length > 0) {
          const tail16k = downsampleChunkTo16k(trailingStreamChunks, sampleRate);
          if (tail16k.length > 0) {
            liveSession.pushChunk(tail16k);
          }
        }
        text = await liveSession.finish(controller.signal);
      }

      if (text === null) {
        const rawPcm = downsampleTo16k(chunks, sampleRate);
        const pcm = trimSilencePcm(rawPcm);
        text = await transcribePcmLocally(pcm, {
          locale: resolvedLocale,
          signal: controller.signal,
          onProgress: (percent) => {
            if (mountedRef.current && !cancelledRef.current) {
              setDownloadProgress(percent < 100 ? percent : null);
            }
          },
        });
      }

      requestRef.current = null;
      if (!mountedRef.current || cancelledRef.current) { finish(); return; }
      const cleaned = cleanVoiceTranscript(text);
      if (!cleaned) throw new Error('empty');
      if (hadLivePreview) {
        callbacksRef.current.onTranscription(cleaned);
        finish();
      } else {
        writeTranscription(cleaned);
      }
    } catch (error) {
      if (mountedRef.current && !cancelledRef.current) {
        console.error('[GandinoVoice] local transcription failed:', error);
        setMessage(formatVoiceError(error, resolvedLocale, labels.error));
      }
      finish();
    }
  }

  async function startLocalWhisperRecording() {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!navigator.mediaDevices?.getUserMedia || !AudioCtx) {
      setMessage(labels.unsupported);
      finish();
      return;
    }

    try {
      // Create & resume AudioContext inside user gesture for iOS / macOS Safari compatibility.
      const audioCtx = new AudioCtx();
      audioCtxRef.current = audioCtx;
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => undefined);
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!mountedRef.current || cancelledRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        stopAudioGraph();
        finish();
        return;
      }

      streamRef.current = stream;
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => undefined);
      }
      sampleRateRef.current = audioCtx.sampleRate || 48_000;
      pcmChunksRef.current = [];
      streamPendingChunksRef.current = [];
      streamPendingSamplesRef.current = 0;
      liveTinyPreviewRef.current = '';

      liveTinySessionRef.current?.cancel();
      liveTinySessionRef.current = createLiveTinyAsrSession({
        locale: resolvedLocale,
        onPartial: (liveText) => {
          if (!mountedRef.current || cancelledRef.current) return;
          const cleaned = cleanVoiceTranscript(liveText);
          if (cleaned) {
            liveTinyPreviewRef.current = cleaned;
            callbacksRef.current.onTranscription(cleaned);
          }
        },
        onProgress: (percent) => {
          if (mountedRef.current && !cancelledRef.current) {
            setDownloadProgress(percent < 100 ? percent : null);
          }
        },
      });

      const streamBatchThreshold = Math.max(2048, Math.round(sampleRateRef.current * 0.25));
      const source = audioCtx.createMediaStreamSource(stream);
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;

      processor.onaudioprocess = (event) => {
        if (cancelledRef.current) return;
        const channel = event.inputBuffer.getChannelData(0);
        if (channel && channel.length > 0) {
          const copy = new Float32Array(channel);
          pcmChunksRef.current.push(copy);
          if (liveTinySessionRef.current) {
            streamPendingChunksRef.current.push(copy);
            streamPendingSamplesRef.current += copy.length;
            if (streamPendingSamplesRef.current >= streamBatchThreshold) {
              const batch = streamPendingChunksRef.current;
              streamPendingChunksRef.current = [];
              streamPendingSamplesRef.current = 0;
              const pcm16k = downsampleChunkTo16k(batch, sampleRateRef.current);
              if (pcm16k.length > 0) {
                liveTinySessionRef.current.pushChunk(pcm16k);
              }
            }
          }
        }
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(audioCtx.destination);

      sourceRef.current = source;
      processorRef.current = processor;

      setState('recording');
      // Warm up fallback model if live streaming is not selected for this locale.
      if (resolvedLocale === 'gl') {
        preloadLocalWhisper(resolvedLocale);
      }
      timerRef.current = setTimeout(() => { void stopAndTranscribe(); }, 60_000);
    } catch (error) {
      stopAudioGraph();
      if (mountedRef.current && !cancelledRef.current) {
        console.error('[GandinoVoice] mic start failed:', error);
        setMessage(formatVoiceError(error, resolvedLocale, labels.error));
      }
      finish();
    }
  }

  async function start() {
    if (disabled || inFlightRef.current) return;
    inFlightRef.current = true;
    cancelledRef.current = false;
    callbacksRef.current.onBusyChange(true);
    setMessage(null);
    setDownloadProgress(null);
    setState('requesting');

    const SpeechCtor = typeof navigator !== 'undefined' && navigator.onLine
      ? getNativeSpeechRecognitionCtor()
      : null;

    if (SpeechCtor) {
      try {
        const recognition = new SpeechCtor();
        recognition.lang = resolvedLocale === 'gl' ? 'gl-ES' : 'es-ES';
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        nativeFinalTranscriptRef.current = '';
        nativeInterimTranscriptRef.current = '';
        usingNativeRef.current = true;
        recognitionRef.current = recognition;

        recognition.onstart = () => {
          if (!mountedRef.current || cancelledRef.current) return;
          setState('recording');
          timerRef.current = setTimeout(() => { void stopAndTranscribe(); }, 60_000);
        };

        recognition.onresult = (event) => {
          if (!mountedRef.current || cancelledRef.current) return;
          let finalText = nativeFinalTranscriptRef.current;
          let interimText = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const segment = event.results[i];
            const piece = segment?.[0]?.transcript ?? '';
            if (segment?.isFinal) {
              finalText = `${finalText} ${piece}`.trim();
            } else {
              interimText = `${interimText} ${piece}`.trim();
            }
          }
          nativeFinalTranscriptRef.current = finalText;
          nativeInterimTranscriptRef.current = interimText;
          const livePreview = cleanVoiceTranscript(`${finalText} ${interimText}`);
          if (livePreview) {
            callbacksRef.current.onTranscription(livePreview);
          }
        };

        recognition.onerror = (event) => {
          if (!mountedRef.current || cancelledRef.current) return;
          const errCode = event.error ?? '';
          stopNativeRecognition(true);
          if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
          }
          if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
            setMessage(formatVoiceError(new Error('NotAllowedError'), resolvedLocale, labels.error));
            finish();
            return;
          }
          if (errCode === 'no-speech') {
            const existing = cleanVoiceTranscript(nativeFinalTranscriptRef.current);
            if (!existing) {
              setMessage(formatVoiceError(new Error('empty'), resolvedLocale, labels.error));
            }
            finish();
            return;
          }
          // Network or engine glitch: fall back seamlessly to local Whisper worker.
          usingNativeRef.current = false;
          void startLocalWhisperRecording();
        };

        recognition.onend = () => {
          if (!mountedRef.current || cancelledRef.current || !usingNativeRef.current) return;
          if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
          }
          const finalClean = cleanVoiceTranscript(
            `${nativeFinalTranscriptRef.current} ${nativeInterimTranscriptRef.current}`,
          );
          if (finalClean) {
            callbacksRef.current.onTranscription(finalClean);
          }
          finish();
        };

        recognition.start();
        return;
      } catch {
        stopNativeRecognition(true);
        usingNativeRef.current = false;
      }
    }

    await startLocalWhisperRecording();
  }

  const busy = state !== 'idle';
  const transcribingStatus = downloadProgress !== null
    ? (resolvedLocale === 'gl'
      ? `Descargando modelo de voz (${downloadProgress}%) - só a primeira vez…`
      : `Descargando modelo de voz (${downloadProgress}%) - solo la primera vez…`)
    : labels.transcribing;
  const status = state === 'requesting'
    ? labels.requesting
    : state === 'recording'
      ? labels.recording
      : state === 'writing'
        ? labels.writing
        : transcribingStatus;

  return <>
    <button type="button"
      aria-label={state === 'recording' ? labels.stop : labels.start}
      title={state === 'recording' ? labels.stop : labels.start}
      aria-pressed={state === 'recording'}
      disabled={(disabled && !busy) || (busy && state !== 'recording')}
      onClick={() => state === 'recording' ? void stopAndTranscribe() : void start()}
      className={`grid size-11 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-40 ${state === 'recording' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}>
      {state === 'recording' ? <Square className="size-4 fill-current" aria-hidden="true" /> : <Mic className="size-5" aria-hidden="true" />}
    </button>
    <AnimatePresence>
      {(busy || message) ? <motion.div
        initial={{ opacity: 0, y: reducedMotion ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .18 }}
        className="absolute inset-x-0 bottom-full mb-3 flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-card px-4 py-2 shadow-sm"
        data-gandino-voice-status>
        {busy ? state === 'recording' ? <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center gap-1">
          {[.5, .9, .65, 1, .45].map((height, index) => <motion.span key={index} className="h-6 w-1 rounded-full bg-primary"
            animate={{ scaleY: reducedMotion ? height : [height, 1, .25, height] }}
            transition={{ duration: .9, repeat: reducedMotion ? 0 : Infinity, delay: index * .12 }} />)}
        </span> : reducedMotion ? <Mic className="size-5 text-primary" aria-hidden="true" /> : <GandeoThinkingOrb state="composing" size="compact" decorative /> : null}
        <span role="status" aria-live="polite" className="flex-1 text-sm text-foreground">{message ?? status}</span>
        {state === 'recording' || state === 'transcribing' || state === 'requesting' || message ? <button type="button" aria-label={labels.cancel} title={labels.cancel}
          onClick={() => message ? setMessage(null) : cancel()} className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"><X className="size-4" aria-hidden="true" /></button> : null}
      </motion.div> : null}
    </AnimatePresence>
  </>;
}
