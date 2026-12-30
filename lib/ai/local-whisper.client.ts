'use client';

type WorkerResponse =
  | { type: 'progress'; progress: number }
  | { type: 'ready'; id: number }
  | { type: 'preload_error'; id: number; message: string }
  | { type: 'result'; id: number; text: string }
  | { type: 'error'; id: number; message: string; candidateLabel?: string; totalCandidates?: number };

const TARGET_SAMPLE_RATE = 16_000;

let sharedWorker: Worker | null = null;
const activeCandidateIdxByLocale: Record<'es' | 'gl', number> = { es: 0, gl: 0 };
let clearedCorruptCache = false;
let persistenceRequested = false;
let preloadedLocale: 'es' | 'gl' | null = null;
let nextRequestId = 1;

function requestPersistentBrowserCache() {
  if (persistenceRequested) return;
  persistenceRequested = true;
  try {
    void navigator.storage?.persist?.().catch(() => undefined);
  } catch {
    // Ignore unsupported storage persistence APIs.
  }
}

function resetWorker() {
  if (sharedWorker) {
    try {
      sharedWorker.terminate();
    } catch {
      // Ignore worker termination errors.
    }
    sharedWorker = null;
  }
  preloadedLocale = null;
}

/**
 * Box-filtered (anti-aliased) downsampling to 16 kHz mono + gentle peak normalization
 * so high-frequency consonants and quiet barn recordings remain crisp for Whisper.
 */
export function downsampleTo16k(chunks: Float32Array[], inputSampleRate: number): Float32Array {
  let totalLength = 0;
  for (const chunk of chunks) totalLength += chunk.length;
  if (totalLength === 0) return new Float32Array(0);

  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  let output: Float32Array;
  if (inputSampleRate === TARGET_SAMPLE_RATE) {
    output = merged;
  } else {
    const ratio = inputSampleRate / TARGET_SAMPLE_RATE;
    const outputLength = Math.max(1, Math.floor(merged.length / ratio));
    output = new Float32Array(outputLength);
    for (let i = 0; i < outputLength; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(merged.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
      let sum = 0;
      for (let j = start; j < end; j++) {
        sum += merged[j] ?? 0;
      }
      output[i] = sum / (end - start);
    }
  }

  let peak = 0;
  for (let i = 0; i < output.length; i++) {
    const abs = Math.abs(output[i]);
    if (abs > peak) peak = abs;
  }
  if (peak > 0.015 && peak < 0.75) {
    const gain = Math.min(6, 0.9 / peak);
    for (let i = 0; i < output.length; i++) {
      output[i] = Math.max(-1, Math.min(1, output[i] * gain));
    }
  }

  return output;
}

function getWorker(): Worker {
  if (typeof Worker === 'undefined') {
    throw new Error('web_worker_unsupported');
  }
  if (!sharedWorker) {
    const w = new Worker(new URL('./local-whisper.worker.ts', import.meta.url));
    w.addEventListener('error', () => {
      if (sharedWorker === w) {
        resetWorker();
      }
    });
    w.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
      if (event.data?.type === 'preload_error' && sharedWorker === w) {
        // transformers.js webInitChain stays permanently rejected after a failure inside a worker,
        // so discard the worker immediately and let transcribe spawn a clean one.
        resetWorker();
      }
    });
    sharedWorker = w;
  }
  return sharedWorker;
}

export function preloadLocalWhisper(locale: 'es' | 'gl' = 'es'): void {
  requestPersistentBrowserCache();
  if (preloadedLocale === locale) return;
  try {
    const worker = getWorker();
    preloadedLocale = locale;
    worker.postMessage({
      type: 'preload',
      id: nextRequestId++,
      locale,
      candidateIdx: activeCandidateIdxByLocale[locale],
    });
  } catch {
    // Handled cleanly on transcribe.
  }
}

function runSingleWorkerAttempt(
  pcm: Float32Array,
  locale: 'es' | 'gl',
  candidateIdx: number,
  clearCache: boolean,
  options: {
    signal?: AbortSignal;
    onProgress?: (percent: number) => void;
  },
): Promise<string> {
  if (options.signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }

  const worker = getWorker();
  const id = nextRequestId++;
  const copy = new Float32Array(pcm);

  return new Promise<string>((resolve, reject) => {
    function cleanup() {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      options.signal?.removeEventListener('abort', onAbort);
    }

    function onAbort() {
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    }

    function onError(event: ErrorEvent) {
      cleanup();
      resetWorker();
      const err = new Error(`worker_error:${event.message || 'unknown'}`) as Error & { totalCandidates?: number };
      err.totalCandidates = 3;
      reject(err);
    }

    function onMessage(event: MessageEvent<WorkerResponse>) {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'progress') {
        options.onProgress?.(msg.progress);
        return;
      }
      if ('id' in msg && msg.id !== id) return;
      cleanup();
      if (msg.type === 'result') {
        resolve(msg.text);
      } else if (msg.type === 'error') {
        const label = msg.candidateLabel ? `${msg.candidateLabel}:` : '';
        const err = new Error(`${label}${msg.message || 'local_whisper_error'}`) as Error & { totalCandidates?: number };
        err.totalCandidates = msg.totalCandidates;
        reject(err);
      }
    }

    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    options.signal?.addEventListener('abort', onAbort, { once: true });

    // Always run strictly in the background Web Worker so the main UI thread never freezes.
    worker.postMessage(
      { type: 'transcribe', id, audio: copy, locale, candidateIdx, clearCache },
      [copy.buffer],
    );
  });
}

export async function transcribePcmLocally(
  pcm: Float32Array,
  options: {
    locale?: 'es' | 'gl';
    signal?: AbortSignal;
    onProgress?: (percent: number) => void;
  } = {},
): Promise<string> {
  if (options.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  if (pcm.length < TARGET_SAMPLE_RATE * 0.2) {
    throw new Error('audio_too_short');
  }

  requestPersistentBrowserCache();

  const locale: 'es' | 'gl' = options.locale === 'gl' ? 'gl' : 'es';
  const errors: string[] = [];
  let clearCacheNext = false;

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await runSingleWorkerAttempt(
        pcm,
        locale,
        activeCandidateIdxByLocale[locale],
        clearCacheNext,
        options,
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw error;
      }

      const raw = error instanceof Error ? error.message : String(error);
      const totalCandidates = (error as { totalCandidates?: number })?.totalCandidates ?? 2;
      errors.push(raw.slice(0, 120));
      clearCacheNext = false;

      // Always terminate the worker on failure so WASM/transformers.js state starts fresh.
      resetWorker();

      if (!clearedCorruptCache && /protobuf|onnx|cache|fetch|quota|parse|corrupt|gzip|decompression|tinyasr_load/i.test(raw)) {
        clearedCorruptCache = true;
        clearCacheNext = true;
        continue;
      }

      if (activeCandidateIdxByLocale[locale] + 1 < totalCandidates) {
        activeCandidateIdxByLocale[locale] += 1;
        continue;
      }
      break;
    }
  }

  throw new Error(errors.join(' | ') || 'local_whisper_unavailable');
}
