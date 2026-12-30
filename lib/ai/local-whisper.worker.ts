/// <reference lib="webworker" />

import {
  applyTinyAsrStreamEvents,
  createTinyAsrStreamState,
  joinTinyAsrWords,
  type TinyAsrStreamEvent,
  type TinyAsrStreamState,
  type TinyAsrWord,
} from './voice-postprocess';

type AsrResult = { text?: string } | Array<{ text?: string }>;
type AsrPipeline = {
  (audio: Float32Array, options?: Record<string, unknown>): Promise<AsrResult>;
  dispose?: () => Promise<void>;
};

type WorkerRequest =
  | { type: 'preload'; id: number; locale?: 'es' | 'gl'; candidateIdx?: number }
  | {
      type: 'transcribe';
      id: number;
      audio: Float32Array;
      locale: 'es' | 'gl';
      candidateIdx?: number;
      clearCache?: boolean;
    }
  | { type: 'stream_start'; id: number; locale: 'es' | 'gl'; candidateIdx?: number }
  | { type: 'stream_chunk'; id: number; audio: Float32Array }
  | { type: 'stream_finish'; id: number }
  | { type: 'stream_cancel'; id: number };

type ProgressInfo = {
  file?: string;
  progress?: number;
  loaded?: number;
  total?: number;
};

type TinyAsrCandidate = {
  engine: 'tinyasr';
  label: 'tinyasr-wasm';
};

type WhisperCandidate = {
  engine: 'whisper';
  label: 'small-webgpu' | 'base-wasm';
  modelId: string;
  device: 'webgpu' | 'wasm';
  dtype: 'q8' | 'q4' | { encoder_model: string; decoder_model_merged: string };
};

type ModelCandidate = TinyAsrCandidate | WhisperCandidate;

type TinyAsrExports = {
  memory: WebAssembly.Memory;
  tinyasr_alloc: (size: number) => number;
  tinyasr_dealloc: (ptr: number, size: number) => void;
  tinyasr_load: (
    modelPtr: number,
    modelLen: number,
    vadPtr: number,
    vadLen: number,
    errPtr: number,
    errLen: number,
  ) => number;
  tinyasr_set_para?: (
    model: number,
    paraPtr: number,
    paraLen: number,
    errPtr: number,
    errLen: number,
  ) => number;
  tinyasr_clock: () => number;
  tinyasr_session_new: (
    model: number,
    langPtr: number,
    clock: number,
    beam: number,
    paraMode: number,
    errPtr: number,
    errLen: number,
  ) => number;
  tinyasr_session_push: (session: number, pcmPtr: number, len: number) => number;
  tinyasr_session_finish: (session: number) => number;
  tinyasr_session_free: (session: number) => void;
  tinyasr_file_new: (
    model: number,
    langPtr: number,
    beam: number,
    errPtr: number,
    errLen: number,
  ) => number;
  tinyasr_file_push: (file: number, pcmPtr: number, len: number) => number;
  tinyasr_file_next: (file: number) => number;
  tinyasr_file_finish: (file: number) => number;
  tinyasr_file_free: (file: number) => void;
};

type TinyAsrRuntime = {
  exports: TinyAsrExports;
  modelPtr: number;
};

const TINYASR_CACHE_NAME = 'gandeo-tinyasr-v1';
const TINYASR_MODEL_BASE = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models';
const TINYASR_BEAM_WIDTH = 4;
const TINYASR_CHUNK_SAMPLES = 80_000; // 5 s at 16 kHz

const TINYASR_ASSETS = {
  model: { url: `${TINYASR_MODEL_BASE}/en-es-it-pt.tzf.gz`, approxBytes: 32_201_841 },
  vad: { url: `${TINYASR_MODEL_BASE}/silero_vad.onnx.gz`, approxBytes: 1_880_000 },
  para: { url: `${TINYASR_MODEL_BASE}/tinypar.tpar.gz`, approxBytes: 715_000 },
} as const;

let webGpuSupportPromise: Promise<boolean> | null = null;
const candidatesByLocale = new Map<'es' | 'gl', ModelCandidate[]>();

let tinyAsrPromise: Promise<TinyAsrRuntime> | null = null;
let loadedWhisperLabel: string | null = null;
let activeWhisperPromise: Promise<AsrPipeline> | null = null;
let transformersConfigured = false;

let activeStreamSession: {
  id: number;
  runtime: TinyAsrRuntime;
  sessionPtr: number;
  state: TinyAsrStreamState;
  lastText: string;
} | null = null;

function disposeActiveStreamSession() {
  if (!activeStreamSession) return;
  const { runtime, sessionPtr } = activeStreamSession;
  activeStreamSession = null;
  try {
    runtime.exports.tinyasr_session_free(sessionPtr);
  } catch {
    // Ignore free errors on worker cleanup.
  }
}

function createProgressEmitter() {
  let lastSentPct = -1;
  let lastSentAt = 0;

  return function emitProgress(pct: number, force = false) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    const now = performance.now();
    if (!force && (clamped === lastSentPct || now - lastSentAt < 180)) {
      return;
    }
    lastSentPct = clamped;
    lastSentAt = now;
    self.postMessage({ type: 'progress', progress: clamped });
  };
}

async function detectWebGpuSupport(): Promise<boolean> {
  if (webGpuSupportPromise) return webGpuSupportPromise;
  webGpuSupportPromise = (async () => {
    try {
      const nav = self.navigator as Navigator & {
        gpu?: {
          requestAdapter?: () => Promise<{ isFallbackAdapter?: boolean } | null>;
        };
      };
      if (!nav?.gpu?.requestAdapter) return false;
      const adapter = await nav.gpu.requestAdapter();
      return Boolean(adapter && !adapter.isFallbackAdapter);
    } catch {
      return false;
    }
  })();
  return webGpuSupportPromise;
}

async function getCandidates(locale: 'es' | 'gl'): Promise<ModelCandidate[]> {
  const cached = candidatesByLocale.get(locale);
  if (cached) return cached;

  const list: ModelCandidate[] = [];

  if (locale === 'gl') {
    const hasWebGpu = await detectWebGpuSupport();
    if (hasWebGpu) {
      // On Galician with hardware WebGPU, whisper-small gives stronger Galician orthography.
      list.push({
        engine: 'whisper',
        label: 'small-webgpu',
        modelId: 'onnx-community/whisper-small',
        device: 'webgpu',
        dtype: { encoder_model: 'q4', decoder_model_merged: 'q4' },
      });
    }
  }

  // Primary local engine: Telegram TinyASR INT4 Zipformer (~34 MB total, ~30x realtime in 1-thread WASM,
  // 100% accuracy on dictated ES ear tags & animal numbers in Spanish and Galician).
  list.push({
    engine: 'tinyasr',
    label: 'tinyasr-wasm',
  });

  // Safety fallback if the browser lacks WASM SIMD128 or TinyASR assets cannot be fetched.
  list.push({
    engine: 'whisper',
    label: 'base-wasm',
    modelId: 'onnx-community/whisper-base',
    device: 'wasm',
    dtype: 'q8',
  });

  candidatesByLocale.set(locale, list);
  return list;
}

async function openTinyAsrCache(): Promise<Cache | null> {
  try {
    if (typeof self.caches === 'undefined') return null;
    return await self.caches.open(TINYASR_CACHE_NAME);
  } catch {
    return null;
  }
}

async function fetchCachedBytes(
  url: string,
  approxBytes: number,
  onChunk?: (loaded: number, total: number) => void,
): Promise<Uint8Array> {
  const cache = await openTinyAsrCache();
  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit && hit.ok) {
        const buf = new Uint8Array(await hit.arrayBuffer());
        if (buf.byteLength > 0) {
          onChunk?.(buf.byteLength, buf.byteLength);
          return buf;
        }
      }
    } catch {
      // Ignore cache read failures and fall through to network.
    }
  }

  const response = await fetch(url, { credentials: 'omit' });
  if (!response.ok) {
    throw new Error(`tinyasr_fetch_${response.status}`);
  }

  const headerTotal = Number(response.headers.get('content-length') || '0');
  const total = Number.isFinite(headerTotal) && headerTotal > 0 ? headerTotal : approxBytes;

  let bytes: Uint8Array;
  if (response.body) {
    const reader = response.body.getReader();
    const parts: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        parts.push(value);
        loaded += value.byteLength;
        onChunk?.(loaded, Math.max(total, loaded));
      }
    }
    bytes = new Uint8Array(loaded);
    let offset = 0;
    for (const part of parts) {
      bytes.set(part, offset);
      offset += part.byteLength;
    }
  } else {
    bytes = new Uint8Array(await response.arrayBuffer());
    onChunk?.(bytes.byteLength, bytes.byteLength);
  }

  if (bytes.byteLength === 0) {
    throw new Error('tinyasr_empty_asset');
  }

  if (cache) {
    try {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      await cache.put(
        url,
        new Response(copy.buffer, {
          status: 200,
          headers: { 'Content-Type': 'application/octet-stream' },
        }),
      );
    } catch {
      // Storage quota exceeded or private browsing — continue in memory.
    }
  }

  return bytes;
}

async function maybeGunzip(bytes: Uint8Array): Promise<Uint8Array> {
  if (bytes.byteLength < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    return bytes;
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('decompression_stream_unsupported');
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const stream = new Blob([copy.buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function fetchTinyAsrWasm(): Promise<Uint8Array> {
  const origin = self.location?.origin;
  if (!origin || origin === 'null') {
    throw new Error('tinyasr_origin_unavailable');
  }

  const relaxedUrl = new URL('/vendor/tinyasr/tinyasr-relaxed.wasm', origin).href;
  try {
    const relaxedBytes = await fetchCachedBytes(relaxedUrl, 882_000);
    const copy = new Uint8Array(relaxedBytes.byteLength);
    copy.set(relaxedBytes);
    if (WebAssembly.validate(copy.buffer)) {
      return relaxedBytes;
    }
  } catch {
    // Fall back to standard SIMD128 build below.
  }

  const simdUrl = new URL('/vendor/tinyasr/tinyasr.wasm', origin).href;
  const simdBytes = await fetchCachedBytes(simdUrl, 886_000);
  const copy = new Uint8Array(simdBytes.byteLength);
  copy.set(simdBytes);
  if (!WebAssembly.validate(copy.buffer)) {
    throw new Error('wasm_simd_unsupported');
  }
  return simdBytes;
}

function readCString(memory: WebAssembly.Memory, ptr: number): string {
  if (!ptr) return '';
  const view = new Uint8Array(memory.buffer);
  let end = ptr;
  while (end < view.length && view[end] !== 0) end++;
  return new TextDecoder().decode(view.slice(ptr, end));
}

function allocBytes(ex: TinyAsrExports, bytes: Uint8Array): [number, number] {
  const ptr = ex.tinyasr_alloc(bytes.byteLength);
  new Uint8Array(ex.memory.buffer).set(bytes, ptr);
  return [ptr, bytes.byteLength];
}

function allocCString(ex: TinyAsrExports, text: string): [number, number] {
  return allocBytes(ex, new TextEncoder().encode(`${text}\0`));
}

async function loadTinyAsrRuntime(): Promise<TinyAsrRuntime> {
  const emitProgress = createProgressEmitter();
  const totals = new Map<string, { loaded: number; total: number }>([
    ['model', { loaded: 0, total: TINYASR_ASSETS.model.approxBytes }],
    ['vad', { loaded: 0, total: TINYASR_ASSETS.vad.approxBytes }],
    ['para', { loaded: 0, total: TINYASR_ASSETS.para.approxBytes }],
  ]);

  const updateTotalProgress = (key: string, loaded: number, total: number) => {
    totals.set(key, { loaded, total });
    let loadedSum = 0;
    let totalSum = 0;
    for (const item of totals.values()) {
      loadedSum += item.loaded;
      totalSum += item.total;
    }
    if (totalSum > 0) {
      emitProgress(Math.min(99, (loadedSum / totalSum) * 100));
    }
  };

  const [wasmBytes, modelGz, vadGz, paraGz] = await Promise.all([
    fetchTinyAsrWasm(),
    fetchCachedBytes(TINYASR_ASSETS.model.url, TINYASR_ASSETS.model.approxBytes, (l, t) =>
      updateTotalProgress('model', l, t),
    ),
    fetchCachedBytes(TINYASR_ASSETS.vad.url, TINYASR_ASSETS.vad.approxBytes, (l, t) =>
      updateTotalProgress('vad', l, t),
    ),
    fetchCachedBytes(TINYASR_ASSETS.para.url, TINYASR_ASSETS.para.approxBytes, (l, t) =>
      updateTotalProgress('para', l, t),
    ).catch(() => null),
  ]);

  const [modelBytes, vadBytes, paraBytes] = await Promise.all([
    maybeGunzip(modelGz),
    maybeGunzip(vadGz),
    paraGz ? maybeGunzip(paraGz).catch(() => null) : Promise.resolve(null),
  ]);

  const wasmCopy = new Uint8Array(wasmBytes.byteLength);
  wasmCopy.set(wasmBytes);
  const wasmModule = new WebAssembly.Module(wasmCopy.buffer);
  const instance = new WebAssembly.Instance(wasmModule, {
    env: { now: () => performance.now() / 1000 },
  });
  const ex = instance.exports as unknown as TinyAsrExports;

  const [modelPtrArg, modelLen] = allocBytes(ex, modelBytes);
  const [vadPtrArg, vadLen] = allocBytes(ex, vadBytes);
  const errPtr = ex.tinyasr_alloc(256);
  new Uint8Array(ex.memory.buffer)[errPtr] = 0;

  let modelPtr = 0;
  let loadError = '';
  try {
    modelPtr = ex.tinyasr_load(modelPtrArg, modelLen, vadPtrArg, vadLen, errPtr, 256);
    loadError = readCString(ex.memory, errPtr);
  } finally {
    ex.tinyasr_dealloc(modelPtrArg, modelLen);
    ex.tinyasr_dealloc(vadPtrArg, vadLen);
    ex.tinyasr_dealloc(errPtr, 256);
  }

  if (!modelPtr) {
    throw new Error(loadError || 'tinyasr_load_failed');
  }

  if (paraBytes && ex.tinyasr_set_para) {
    const [paraPtr, paraLen] = allocBytes(ex, paraBytes);
    const paraErrPtr = ex.tinyasr_alloc(256);
    try {
      ex.tinyasr_set_para(modelPtr, paraPtr, paraLen, paraErrPtr, 256);
    } finally {
      ex.tinyasr_dealloc(paraPtr, paraLen);
      ex.tinyasr_dealloc(paraErrPtr, 256);
    }
  }

  emitProgress(100, true);
  return { exports: ex, modelPtr };
}

async function ensureTinyAsr(): Promise<TinyAsrRuntime> {
  if (!tinyAsrPromise) {
    tinyAsrPromise = loadTinyAsrRuntime().catch((error) => {
      tinyAsrPromise = null;
      throw error;
    });
  }
  return tinyAsrPromise;
}

function transcribeWithTinyAsr(runtime: TinyAsrRuntime, pcm: Float32Array): string {
  const { exports: ex, modelPtr } = runtime;
  // TinyASR en-es-it-pt pack supports 'es', 'it', 'pt'; Spanish ('es') also outperforms
  // Portuguese and whisper-base on Galician farm recordings (including 100% digit accuracy).
  const [langPtr, langLen] = allocCString(ex, 'es');
  const errPtr = ex.tinyasr_alloc(512);
  new Uint8Array(ex.memory.buffer)[errPtr] = 0;

  let filePtr = 0;
  let createError = '';
  try {
    filePtr = ex.tinyasr_file_new(modelPtr, langPtr, TINYASR_BEAM_WIDTH, errPtr, 512);
    createError = readCString(ex.memory, errPtr);
  } finally {
    ex.tinyasr_dealloc(langPtr, langLen);
    ex.tinyasr_dealloc(errPtr, 512);
  }

  if (!filePtr) {
    throw new Error(createError || 'tinyasr_file_new_failed');
  }

  const words: TinyAsrWord[] = [];
  const drain = () => {
    for (;;) {
      const jsonPtr = ex.tinyasr_file_next(filePtr);
      if (!jsonPtr) break;
      const rawJson = readCString(ex.memory, jsonPtr);
      if (!rawJson) continue;
      const parsed = JSON.parse(rawJson) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object') {
            words.push(item as TinyAsrWord);
          }
        }
      }
    }
  };

  try {
    for (let offset = 0; offset < pcm.length; offset += TINYASR_CHUNK_SAMPLES) {
      const chunk = pcm.subarray(offset, Math.min(offset + TINYASR_CHUNK_SAMPLES, pcm.length));
      const pcmPtr = ex.tinyasr_alloc(chunk.length * 4);
      new Float32Array(ex.memory.buffer, pcmPtr, chunk.length).set(chunk);
      try {
        ex.tinyasr_file_push(filePtr, pcmPtr, chunk.length);
      } finally {
        ex.tinyasr_dealloc(pcmPtr, chunk.length * 4);
      }
      drain();
    }
    ex.tinyasr_file_finish(filePtr);
    drain();
  } finally {
    ex.tinyasr_file_free(filePtr);
  }

  return joinTinyAsrWords(words);
}

async function loadWhisperCandidate(candidate: WhisperCandidate): Promise<AsrPipeline> {
  const { env, pipeline } = await import('@huggingface/transformers');
  if (!transformersConfigured) {
    transformersConfigured = true;
    env.allowLocalModels = false;
    env.useBrowserCache = true;
    (env as unknown as { useWasmCache?: boolean }).useWasmCache = false;
    if (env.backends?.onnx?.wasm) {
      env.backends.onnx.wasm.numThreads = 1;
      (env.backends.onnx.wasm as unknown as { wasmPaths?: unknown }).wasmPaths = undefined;
    }
  }

  const fileTotals = new Map<string, { loaded: number; total: number }>();
  const emitProgress = createProgressEmitter();

  const instance = await (pipeline('automatic-speech-recognition', candidate.modelId, {
    dtype: candidate.dtype as never,
    device: candidate.device,
    progress_callback: (event: unknown) => {
      const info = event as ProgressInfo | null;
      if (!info) return;
      if (info.file && typeof info.loaded === 'number' && typeof info.total === 'number' && info.total > 0) {
        fileTotals.set(info.file, { loaded: info.loaded, total: info.total });
        let loadedSum = 0;
        let totalSum = 0;
        for (const item of fileTotals.values()) {
          loadedSum += item.loaded;
          totalSum += item.total;
        }
        if (totalSum > 0) {
          emitProgress(Math.min(99, (loadedSum / totalSum) * 100));
        }
        return;
      }
      if (typeof info.progress === 'number' && Number.isFinite(info.progress) && fileTotals.size === 0) {
        emitProgress(Math.min(99, info.progress));
      }
    },
  }) as Promise<unknown>);

  emitProgress(100, true);
  return instance as AsrPipeline;
}

async function ensureWhisperPipeline(candidate: WhisperCandidate): Promise<AsrPipeline> {
  if (!activeWhisperPromise || loadedWhisperLabel !== candidate.label) {
    loadedWhisperLabel = candidate.label;
    activeWhisperPromise = loadWhisperCandidate(candidate).catch((error) => {
      activeWhisperPromise = null;
      loadedWhisperLabel = null;
      throw error;
    });
  }
  return activeWhisperPromise;
}

self.addEventListener('message', async (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;
  if (!data) return;

  const locale: 'es' | 'gl' = 'locale' in data && data.locale === 'gl' ? 'gl' : 'es';
  const requestedIdx = 'candidateIdx' in data && typeof data.candidateIdx === 'number' ? data.candidateIdx : 0;

  if (data.type === 'stream_cancel') {
    if (activeStreamSession && activeStreamSession.id === data.id) {
      disposeActiveStreamSession();
    }
    return;
  }

  if (data.type === 'stream_start') {
    disposeActiveStreamSession();
    try {
      const candidates = await getCandidates(locale);
      const safeIdx = Math.max(0, Math.min(requestedIdx, candidates.length - 1));
      const candidate = candidates[safeIdx];
      if (candidate.engine !== 'tinyasr') {
        self.postMessage({ type: 'stream_unsupported', id: data.id });
        return;
      }
      const runtime = await ensureTinyAsr();
      const ex = runtime.exports;
      const [langPtr, langLen] = allocCString(ex, 'es');
      const errPtr = ex.tinyasr_alloc(512);
      new Uint8Array(ex.memory.buffer)[errPtr] = 0;
      let sessionPtr = 0;
      let createError = '';
      try {
        sessionPtr = ex.tinyasr_session_new(
          runtime.modelPtr,
          langPtr,
          ex.tinyasr_clock(),
          TINYASR_BEAM_WIDTH,
          0,
          errPtr,
          512,
        );
        createError = readCString(ex.memory, errPtr);
      } finally {
        ex.tinyasr_dealloc(langPtr, langLen);
        ex.tinyasr_dealloc(errPtr, 512);
      }
      if (!sessionPtr) {
        throw new Error(createError || 'tinyasr_session_new_failed');
      }
      activeStreamSession = {
        id: data.id,
        runtime,
        sessionPtr,
        state: createTinyAsrStreamState(),
        lastText: '',
      };
      self.postMessage({ type: 'stream_started', id: data.id });
    } catch (error) {
      disposeActiveStreamSession();
      self.postMessage({
        type: 'stream_error',
        id: data.id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
    return;
  }

  if (data.type === 'stream_chunk') {
    if (!activeStreamSession || activeStreamSession.id !== data.id || data.audio.length === 0) {
      return;
    }
    try {
      const { runtime, sessionPtr, state } = activeStreamSession;
      const ex = runtime.exports;
      const pcmPtr = ex.tinyasr_alloc(data.audio.length * 4);
      new Float32Array(ex.memory.buffer, pcmPtr, data.audio.length).set(data.audio);
      let rawJson = '';
      try {
        const resPtr = ex.tinyasr_session_push(sessionPtr, pcmPtr, data.audio.length);
        rawJson = readCString(ex.memory, resPtr);
      } finally {
        ex.tinyasr_dealloc(pcmPtr, data.audio.length * 4);
      }
      if (rawJson) {
        const parsed = JSON.parse(rawJson) as unknown;
        if (Array.isArray(parsed)) {
          const text = applyTinyAsrStreamEvents(state, parsed as TinyAsrStreamEvent[]);
          if (text && text !== activeStreamSession.lastText) {
            activeStreamSession.lastText = text;
            self.postMessage({ type: 'stream_partial', id: data.id, text });
          }
        }
      }
    } catch (error) {
      disposeActiveStreamSession();
      self.postMessage({
        type: 'stream_error',
        id: data.id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
    return;
  }

  if (data.type === 'stream_finish') {
    if (!activeStreamSession || activeStreamSession.id !== data.id) {
      self.postMessage({ type: 'stream_error', id: data.id, message: 'tinyasr_stream_inactive' });
      return;
    }
    const { runtime, sessionPtr, state } = activeStreamSession;
    activeStreamSession = null;
    try {
      const ex = runtime.exports;
      const resPtr = ex.tinyasr_session_finish(sessionPtr);
      const rawJson = readCString(ex.memory, resPtr);
      let text = applyTinyAsrStreamEvents(state, []);
      if (rawJson) {
        const parsed = JSON.parse(rawJson) as unknown;
        if (Array.isArray(parsed)) {
          text = applyTinyAsrStreamEvents(state, parsed as TinyAsrStreamEvent[]);
        }
      }
      self.postMessage({ type: 'result', id: data.id, text });
    } catch (error) {
      self.postMessage({
        type: 'stream_error',
        id: data.id,
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      try {
        runtime.exports.tinyasr_session_free(sessionPtr);
      } catch {
        // Ignore free errors.
      }
    }
    return;
  }

  if (data.type === 'preload') {
    try {
      const candidates = await getCandidates(locale);
      const safeIdx = Math.max(0, Math.min(requestedIdx, candidates.length - 1));
      const candidate = candidates[safeIdx];
      if (candidate.engine === 'tinyasr') {
        await ensureTinyAsr();
      } else {
        await ensureWhisperPipeline(candidate);
      }
      self.postMessage({ type: 'ready', id: data.id });
    } catch (error) {
      self.postMessage({
        type: 'preload_error',
        id: data.id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
    return;
  }

  if (data.type !== 'transcribe') return;

  let candidateLabel = `idx-${requestedIdx}`;
  let totalCandidates = 2;

  try {
    if (data.clearCache) {
      try {
        await Promise.allSettled([
          self.caches?.delete(TINYASR_CACHE_NAME),
          self.caches?.delete('transformers-cache'),
        ]);
      } catch {
        // Ignore cache deletion errors.
      }
    }

    const candidates = await getCandidates(locale);
    totalCandidates = candidates.length;
    const safeIdx = Math.max(0, Math.min(requestedIdx, candidates.length - 1));
    const candidate = candidates[safeIdx];
    candidateLabel = candidate.label;

    let text = '';
    if (candidate.engine === 'tinyasr') {
      const runtime = await ensureTinyAsr();
      text = transcribeWithTinyAsr(runtime, data.audio);
    } else {
      const transcriber = await ensureWhisperPipeline(candidate);
      const output = await transcriber(data.audio, {
        language: locale === 'gl' ? 'galician' : 'spanish',
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: false,
      });
      text = Array.isArray(output)
        ? output.map((chunk) => chunk.text ?? '').join(' ').trim()
        : (output.text ?? '').trim();
    }

    self.postMessage({ type: 'result', id: data.id, text });
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    self.postMessage({
      type: 'error',
      id: data.id,
      candidateLabel,
      totalCandidates,
      message: raw || 'local_asr_error',
    });
  }
});
