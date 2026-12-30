import 'server-only';
import { assertFileSignature } from '@/lib/security/file-signatures';
import { enforceRateLimit } from '@/lib/rate-limit/rate-limit.service';
import {
  cleanVoiceTranscript,
  LIVESTOCK_TRANSCRIPTION_PROMPT_ES,
  LIVESTOCK_TRANSCRIPTION_PROMPT_GL,
} from '@/lib/ai/voice-postprocess';

export async function transcribeAudio(
  bytes: ArrayBuffer,
  input: { filename: string; mimeType: string; farmId: string; userId: string; locale?: 'es' | 'gl' },
): Promise<string> {
  if (bytes.byteLength === 0 || bytes.byteLength > 10 * 1024 * 1024) {
    throw new Error('audio_size_invalid');
  }
  await assertFileSignature(new File([bytes], input.filename, { type: input.mimeType }), input.mimeType);
  await enforceRateLimit({ action: 'ai.audio', identifiers: [input.userId, input.farmId] });

  const groqApiKey = process.env.GROQ_API_KEY?.trim();
  if (!groqApiKey) {
    // Web dictation runs free in-browser (native live SpeechRecognition + local Whisper WASM fallback).
    throw new Error('audio_provider_disabled');
  }

  const formData = new FormData();
  formData.append('file', new Blob([bytes], { type: input.mimeType || 'audio/webm' }), input.filename || 'dictado.webm');
  formData.append('model', process.env.GROQ_STT_MODEL?.trim() || 'whisper-large-v3-turbo');
  formData.append('language', input.locale === 'gl' ? 'gl' : 'es');
  formData.append('temperature', '0');
  formData.append(
    'prompt',
    input.locale === 'gl' ? LIVESTOCK_TRANSCRIPTION_PROMPT_GL : LIVESTOCK_TRANSCRIPTION_PROMPT_ES,
  );

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqApiKey}`,
      },
      body: formData,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`audio_provider_http_${response.status}`);
    }
    const payload = (await response.json()) as { text?: unknown };
    const cleaned = cleanVoiceTranscript(typeof payload.text === 'string' ? payload.text : '');
    if (!cleaned) throw new Error('audio_empty_transcript');
    return cleaned;
  } finally {
    clearTimeout(timeout);
  }
}
