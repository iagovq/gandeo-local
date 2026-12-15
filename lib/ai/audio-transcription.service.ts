import 'server-only';
import { assertFileSignature } from '@/lib/security/file-signatures';
import { enforceRateLimit } from '@/lib/rate-limit/rate-limit.service';

export async function transcribeAudio(
  bytes: ArrayBuffer,
  input: { filename: string; mimeType: string; farmId: string; userId: string },
): Promise<string> {
  if (bytes.byteLength === 0 || bytes.byteLength > 10 * 1024 * 1024) {
    throw new Error('audio_size_invalid');
  }
  await assertFileSignature(new File([bytes], input.filename, { type: input.mimeType }), input.mimeType);
  await enforceRateLimit({ action: 'ai.audio', identifiers: [input.userId, input.farmId] });
  // Server-side Mistral transcription is disabled; web dictation runs locally in-browser via Whisper WASM.
  throw new Error('audio_provider_disabled');
}
