/// <reference lib="webworker" />

import { env, pipeline } from '@huggingface/transformers';

type AsrResult = { text?: string } | Array<{ text?: string }>;
type AsrPipeline = {
  (audio: Float32Array, options?: Record<string, unknown>): Promise<AsrResult>;
  dispose?: () => Promise<void>;
};

type WorkerRequest =
  | { type: 'preload'; id: number; candidateIdx?: number }
  | { type: 'transcribe'; id: number; audio: Float32Array; locale: 'es' | 'gl'; candidateIdx?: number; clearCache?: boolean };

type ProgressInfo = {
  file?: string;
  progress?: number;
  loaded?: number;
  total?: number;
};

type ModelCandidate = {
  label: string;
  modelId: string;
  device: 'webgpu' | 'wasm';
  dtype: 'q8' | 'q4' | { encoder_model: string; decoder_model_merged: string };
};

env.allowLocalModels = false;
env.useBrowserCache = true;
// Avoid fetching ort-wasm-*.mjs from cdn.jsdelivr.net or dynamically importing blob: URLs:
// onnxruntime-web bundles its JS factory inline and Next/Turbopack bundles the same-origin .wasm asset.
(env as unknown as { useWasmCache?: boolean }).useWasmCache = false;
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  (env.backends.onnx.wasm as unknown as { wasmPaths?: unknown }).wasmPaths = undefined;
}

let candidatesCache: ModelCandidate[] | null = null;
let loadedCandidateIdx: number | null = null;
let activePipelinePromise: Promise<AsrPipeline> | null = null;

async function detectWebGpuSupport(): Promise<boolean> {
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
}

async function getCandidates(): Promise<ModelCandidate[]> {
  if (candidatesCache) return candidatesCache;
  const hasWebGpu = await detectWebGpuSupport();
  const list: ModelCandidate[] = [];

  if (hasWebGpu) {
    list.push({
      label: 'small-webgpu',
      modelId: 'onnx-community/whisper-small',
      device: 'webgpu',
      dtype: { encoder_model: 'q4', decoder_model_merged: 'q4' },
    });
  }

  list.push({
    label: 'base-wasm',
    modelId: 'onnx-community/whisper-base',
    device: 'wasm',
    dtype: 'q8',
  });

  list.push({
    label: 'tiny-wasm',
    modelId: 'onnx-community/whisper-tiny',
    device: 'wasm',
    dtype: 'q8',
  });

  candidatesCache = list;
  return list;
}

async function loadCandidate(candidate: ModelCandidate): Promise<AsrPipeline> {
  const fileTotals = new Map<string, { loaded: number; total: number }>();
  let lastSentPct = -1;
  let lastSentAt = 0;

  function emitProgress(pct: number, force = false) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    const now = performance.now();
    if (!force && (clamped === lastSentPct || now - lastSentAt < 180)) {
      return;
    }
    lastSentPct = clamped;
    lastSentAt = now;
    self.postMessage({ type: 'progress', progress: clamped });
  }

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

async function ensurePipeline(candidateIdx: number): Promise<{ transcriber: AsrPipeline; candidate: ModelCandidate; totalCandidates: number }> {
  const candidates = await getCandidates();
  const safeIdx = Math.max(0, Math.min(candidateIdx, candidates.length - 1));
  const candidate = candidates[safeIdx];

  if (!activePipelinePromise || loadedCandidateIdx !== safeIdx) {
    loadedCandidateIdx = safeIdx;
    activePipelinePromise = loadCandidate(candidate);
  }

  const transcriber = await activePipelinePromise;
  return { transcriber, candidate, totalCandidates: candidates.length };
}

self.addEventListener('message', async (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;
  if (!data) return;

  const requestedIdx = typeof data.candidateIdx === 'number' ? data.candidateIdx : 0;

  if (data.type === 'preload') {
    try {
      await ensurePipeline(requestedIdx);
      self.postMessage({ type: 'ready', id: data.id });
    } catch (error) {
      // Signal client so it can discard this worker (transformers.js webInitChain stays rejected on failure).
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
        await self.caches?.delete('transformers-cache');
      } catch {
        // Ignore cache deletion errors.
      }
    }

    const candidates = await getCandidates();
    totalCandidates = candidates.length;
    const safeIdx = Math.max(0, Math.min(requestedIdx, candidates.length - 1));
    candidateLabel = candidates[safeIdx].label;

    const { transcriber } = await ensurePipeline(safeIdx);
    const output = await transcriber(data.audio, {
      language: data.locale === 'gl' ? 'galician' : 'spanish',
      task: 'transcribe',
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: false,
    });
    const text = Array.isArray(output)
      ? output.map((chunk) => chunk.text ?? '').join(' ').trim()
      : (output.text ?? '').trim();

    self.postMessage({ type: 'result', id: data.id, text });
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    self.postMessage({
      type: 'error',
      id: data.id,
      candidateLabel,
      totalCandidates,
      message: raw || 'local_whisper_error',
    });
  }
});
