const TARGET_SAMPLE_RATE = 16_000;

const WHISPER_HALLUCINATION_PATTERNS = [
  /\[(?:BLANK_AUDIO|MÚSICA|MUSICA|SILENCIO|RISAS|APLAUSOS|INCOMPRENSIBLE|NOISE|MUSIC)\]/gi,
  /\((?:música|musica|silencio|risas|aplausos|sonido de fondo|music)\)/gi,
  /^(?:gracias por ver(?: el v[ií]deo)?\.?|suscr[ií]bete(?: al canal)?\.?|subt[ií]tulos realizados por.*|amara\.org.*|¡gracias!?|gracias\.?)$/i,
];

/**
 * Light energy-based Voice Activity Detection (VAD) that trims leading and trailing
 * silence from 16 kHz mono PCM while keeping a 200 ms margin around speech.
 * Returns an empty Float32Array if the recording contains only low-level noise/silence.
 */
export function trimSilencePcm(
  pcm: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE,
): Float32Array {
  if (pcm.length === 0) return pcm;

  const frameSize = Math.max(160, Math.floor(sampleRate * 0.02)); // 20 ms frames
  const frameCount = Math.floor(pcm.length / frameSize);
  if (frameCount === 0) return pcm;

  let maxRms = 0;
  const energies = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    let sumSq = 0;
    const base = f * frameSize;
    for (let i = 0; i < frameSize; i++) {
      const s = pcm[base + i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / frameSize);
    energies[f] = rms;
    if (rms > maxRms) maxRms = rms;
  }

  // Pure silence or imperceptible noise floor.
  if (maxRms < 0.008) {
    return new Float32Array(0);
  }

  const threshold = Math.max(0.012, maxRms * 0.08);
  let firstSpeechFrame = -1;
  let lastSpeechFrame = -1;
  for (let f = 0; f < frameCount; f++) {
    if (energies[f] >= threshold) {
      if (firstSpeechFrame === -1) firstSpeechFrame = f;
      lastSpeechFrame = f;
    }
  }

  if (firstSpeechFrame === -1 || lastSpeechFrame === -1) {
    return new Float32Array(0);
  }

  const padFrames = Math.ceil((sampleRate * 0.2) / frameSize); // 200 ms safety margin
  const startSample = Math.max(0, (firstSpeechFrame - padFrames) * frameSize);
  const endSample = Math.min(pcm.length, (lastSpeechFrame + padFrames + 1) * frameSize);
  return pcm.slice(startSample, endSample);
}

/**
 * Cleans common Whisper/STT artifacts and normalizes livestock dictation
 * (ear tags like "ES 0815 2048 9131", units like "kilos" -> "kg", repetition loops).
 */
export function cleanVoiceTranscript(raw: string): string {
  let text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return '';

  for (const pattern of WHISPER_HALLUCINATION_PATTERNS) {
    text = text.replace(pattern, '').trim();
  }

  // Collapse Whisper repetition loops (same 2-6 word phrase repeated 3+ times consecutively).
  text = text.replace(/\b((?:\S+\s+){1,5}\S+)(?:[,\s]+\1){2,}\b/gi, '$1');

  // Normalize dictated Spanish ear tags: "ES 08 15, 2048 9131" -> "ES081520489131"
  text = text.replace(
    /\bE\s*S[\s,-]*(\d(?:[\s,-]*\d){7,13})\b/gi,
    (_match, digits: string) => `ES${digits.replace(/[\s,-]+/g, '')}`,
  );

  // Normalize common spoken units after numbers ("450 kilos" -> "450 kg").
  text = text.replace(/\b(\d+(?:[.,]\d+)?)\s*(?:kilos|kilogramos|quilos)\b/gi, '$1 kg');
  text = text.replace(/\b(\d+(?:[.,]\d+)?)\s*litros\b/gi, '$1 L');

  return text.replace(/\s{2,}/g, ' ').trim();
}

export const LIVESTOCK_TRANSCRIPTION_PROMPT_ES =
  'Ganadería de vacuno en España y Galicia: crotal ES, Rubia Gallega, Frisona, Asturiana, novilla, ternero, vaca, toro, pesada, parto, cubrición, inseminación, celo, diagnóstico de gestación, destete, lote, parcela, pastoreo, silo, pienso, forraje, plazo de retirada, leche, tanque, células somáticas.';

export const LIVESTOCK_TRANSCRIPTION_PROMPT_GL =
  'Gandería de vacún en Galicia: crotal ES, Rubia Galega, Frisoa, xovenca, becerro, vaca, touro, pesada, parto, cubrición, inseminación, celo, diagnóstico de xestación, destete, lote, parcela, pastoreo, silo, penso, forraxe, prazo de retirada, leite, tanque, células somáticas.';

export type TinyAsrWord = {
  text?: string;
  join?: boolean;
};

export type TinyAsrStreamEvent =
  | { type: 'commit'; words?: TinyAsrWord[] }
  | { type: 'replace'; words?: TinyAsrWord[] }
  | { type: 'partial'; open?: TinyAsrWord[]; tail?: TinyAsrWord[] }
  | { type: string };

export type TinyAsrStreamState = {
  committed: TinyAsrWord[];
  open: TinyAsrWord[];
  tail: TinyAsrWord[];
};

export function createTinyAsrStreamState(): TinyAsrStreamState {
  return { committed: [], open: [], tail: [] };
}

/**
 * Joins TinyASR word tokens preserving paragraph breaks and `join` flags
 * (tokens attached to the previous word without a space).
 */
export function joinTinyAsrWords(words: readonly TinyAsrWord[]): string {
  let out = '';
  for (const word of words) {
    const piece = word?.text ?? '';
    if (!piece) continue;
    if (piece === '\n' || piece === '\n\n') {
      out += piece;
      continue;
    }
    const needsSpace = out.length > 0 && !out.endsWith('\n') && !word.join;
    out += (needsSpace ? ' ' : '') + piece;
  }
  return out.trim();
}

/**
 * Applies a batch of TinyASR streaming events (`partial`, `commit`, `replace`)
 * and returns the current live transcript string.
 */
export function applyTinyAsrStreamEvents(
  state: TinyAsrStreamState,
  events: readonly TinyAsrStreamEvent[],
): string {
  for (const event of events) {
    if (!event || typeof event !== 'object') continue;
    if (event.type === 'commit' && 'words' in event && Array.isArray(event.words)) {
      state.committed.push(...event.words);
      state.open = [];
      state.tail = [];
    } else if (event.type === 'replace' && 'words' in event && Array.isArray(event.words)) {
      state.committed = [...event.words];
      state.open = [];
      state.tail = [];
    } else if (event.type === 'partial') {
      state.open = 'open' in event && Array.isArray(event.open) ? event.open : [];
      state.tail = 'tail' in event && Array.isArray(event.tail) ? event.tail : [];
    }
  }
  return joinTinyAsrWords([...state.committed, ...state.open, ...state.tail]);
}
