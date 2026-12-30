import { NextResponse } from 'next/server';
import {
  appendGandinoExchange,
  listGandinoConversationsForFarm,
} from '@/lib/domain/gandeo/chat-history.service';
import { parseGandeoBotVisualBlocks } from '@/lib/ai/gandeo-bot-visuals';

export async function GET(request: Request) {
  const farmId = new URL(request.url).searchParams.get('farmId')?.trim() ?? '';
  if (!farmId) {
    return NextResponse.json({ error: 'missing_farm_id' }, { status: 400 });
  }

  try {
    const result = await listGandinoConversationsForFarm(farmId);
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : 'conversations_error';
    const status = code === 'unauthenticated' ? 401 : code === 'farm_forbidden' ? 403 : 500;
    return NextResponse.json({ error: code }, { status });
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    farmId?: unknown;
    conversationId?: unknown;
    userContent?: unknown;
    assistantContent?: unknown;
    assistantVisuals?: unknown;
  } | null;

  const farmId = typeof body?.farmId === 'string' ? body.farmId.trim() : '';
  const conversationId = typeof body?.conversationId === 'string' && body.conversationId.trim()
    ? body.conversationId.trim()
    : null;
  const userContent = typeof body?.userContent === 'string' ? body.userContent.trim() : '';
  const assistantContent = typeof body?.assistantContent === 'string' ? body.assistantContent : '';
  const assistantVisuals = parseGandeoBotVisualBlocks(body?.assistantVisuals);

  if (!farmId || !userContent) {
    return NextResponse.json({ error: 'invalid_payload' }, { status: 400 });
  }

  try {
    const result = await appendGandinoExchange({
      farmId,
      conversationId,
      userContent,
      assistantContent,
      assistantVisuals,
    });
    return NextResponse.json(result);
  } catch (error) {
    const code = error instanceof Error ? error.message : 'save_failed';
    const status = code === 'unauthenticated' ? 401 : code === 'farm_forbidden' ? 403 : 500;
    return NextResponse.json({ error: code }, { status });
  }
}
