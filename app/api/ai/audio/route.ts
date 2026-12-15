import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import { transcribeAudio } from '@/lib/ai/audio-transcription.service';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit/rate-limit.service';
import { z } from 'zod';
export const maxDuration = 60;
export async function POST(request: Request) {
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (Number(request.headers.get('content-length') ?? 0) > 4_000_000) return NextResponse.json({ error: 'audio_size_invalid' }, { status: 413 });
  try {
    await enforceRateLimit({ action: 'document.upload', identifiers: [user.id, getClientIp(request.headers)] });
    const body = await request.formData();
    const farmId = z.uuid().parse(body.get('farmId'));
    await assertCurrentUserCanEditFarmData(farmId);
    const file = body.get('file');
    if (!(file instanceof File) || !['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg'].includes(file.type) || file.size === 0 || file.size > 3_500_000) return NextResponse.json({ error: 'audio_invalid' }, { status: 400 });
    const text = await transcribeAudio(await file.arrayBuffer(), { farmId, userId: user.id, filename: file.name, mimeType: file.type });
    return NextResponse.json({ text }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'audio_unavailable' }, { status: 503 });
  }
}
