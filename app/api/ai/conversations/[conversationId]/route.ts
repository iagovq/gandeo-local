import { NextResponse } from 'next/server';
import {
  deleteGandinoConversation,
  getGandinoConversationMessages,
} from '@/lib/domain/gandeo/chat-history.service';

type RouteContext = {
  params: Promise<{ conversationId: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { conversationId } = await context.params;
  const farmId = new URL(request.url).searchParams.get('farmId')?.trim() ?? '';
  if (!farmId || !conversationId) {
    return NextResponse.json({ error: 'missing_params' }, { status: 400 });
  }

  try {
    const result = await getGandinoConversationMessages(conversationId, farmId);
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : 'load_failed';
    const status = code === 'unauthenticated' ? 401 : code === 'farm_forbidden' ? 403 : 500;
    return NextResponse.json({ error: code }, { status });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const { conversationId } = await context.params;
  const farmId = new URL(request.url).searchParams.get('farmId')?.trim() ?? '';
  if (!farmId || !conversationId) {
    return NextResponse.json({ error: 'missing_params' }, { status: 400 });
  }

  try {
    const result = await deleteGandinoConversation(conversationId, farmId);
    return NextResponse.json(result);
  } catch (error) {
    const code = error instanceof Error ? error.message : 'delete_failed';
    const status = code === 'unauthenticated' ? 401 : code === 'farm_forbidden' ? 403 : 500;
    return NextResponse.json({ error: code }, { status });
  }
}
