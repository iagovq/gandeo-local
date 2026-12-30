import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { getCurrentUserFarms } from '@/lib/domain/farms/farm.service';
import { parseGandeoBotVisualBlocks, type GandeoBotVisualBlock } from '@/lib/ai/gandeo-bot-visuals';
import {
  deriveConversationTitle,
  type GandinoConversationSummary,
  type GandinoStoredMessage,
} from '@/lib/domain/gandeo/chat-history.types';

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String(error.code) : '';
  const message = 'message' in error ? String(error.message) : '';
  return code === '42P01' || code === 'PGRST205' || message.includes('gandino_conversations');
}

async function assertUserAndFarm(farmId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('unauthenticated');
  const farms = await getCurrentUserFarms();
  if (!farms.some((farm) => farm.id === farmId)) {
    throw new Error('farm_forbidden');
  }
  return { supabase, userId: user.id };
}

export async function listGandinoConversationsForFarm(
  farmId: string,
  limit = 40,
): Promise<{ conversations: GandinoConversationSummary[]; unavailable?: boolean }> {
  const { supabase, userId } = await assertUserAndFarm(farmId);
  const { data, error } = await supabase
    .from('gandino_conversations')
    .select('id, farm_id, title, created_at, updated_at')
    .eq('farm_id', farmId)
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(limit);

  if (error) {
    if (isMissingTableError(error)) {
      return { conversations: [], unavailable: true };
    }
    throw new Error(error.message);
  }

  return {
    conversations: (data ?? []).map((row) => ({
      id: String(row.id),
      farmId: String(row.farm_id),
      title: String(row.title),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    })),
  };
}

export async function getGandinoConversationMessages(
  conversationId: string,
  farmId: string,
): Promise<{ messages: GandinoStoredMessage[]; unavailable?: boolean }> {
  const { supabase, userId } = await assertUserAndFarm(farmId);
  const { data, error } = await supabase
    .from('gandino_messages')
    .select('id, role, content, visuals, created_at')
    .eq('conversation_id', conversationId)
    .eq('farm_id', farmId)
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(100);

  if (error) {
    if (isMissingTableError(error)) {
      return { messages: [], unavailable: true };
    }
    throw new Error(error.message);
  }

  return {
    messages: (data ?? []).map((row) => {
      const visuals = parseGandeoBotVisualBlocks(row.visuals);
      return {
        id: String(row.id),
        role: row.role === 'user' ? 'user' : 'assistant',
        content: String(row.content ?? ''),
        ...(visuals.length > 0 ? { visuals } : {}),
        createdAt: String(row.created_at),
      };
    }),
  };
}

export async function appendGandinoExchange(input: {
  farmId: string;
  conversationId?: string | null;
  userContent: string;
  assistantContent: string;
  assistantVisuals?: GandeoBotVisualBlock[];
}): Promise<{ conversation: GandinoConversationSummary | null; unavailable?: boolean }> {
  const { supabase, userId } = await assertUserAndFarm(input.farmId);
  const nowIso = new Date().toISOString();
  let conversation: GandinoConversationSummary | null = null;

  if (input.conversationId) {
    const { data, error } = await supabase
      .from('gandino_conversations')
      .update({ updated_at: nowIso })
      .eq('id', input.conversationId)
      .eq('farm_id', input.farmId)
      .eq('user_id', userId)
      .select('id, farm_id, title, created_at, updated_at')
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) return { conversation: null, unavailable: true };
      throw new Error(error.message);
    }

    if (data) {
      conversation = {
        id: String(data.id),
        farmId: String(data.farm_id),
        title: String(data.title),
        createdAt: String(data.created_at),
        updatedAt: String(data.updated_at),
      };
    }
  }

  if (!conversation) {
    const title = deriveConversationTitle(input.userContent);
    const { data, error } = await supabase
      .from('gandino_conversations')
      .insert({
        farm_id: input.farmId,
        user_id: userId,
        title,
        updated_at: nowIso,
      })
      .select('id, farm_id, title, created_at, updated_at')
      .single();

    if (error) {
      if (isMissingTableError(error)) return { conversation: null, unavailable: true };
      throw new Error(error.message);
    }

    conversation = {
      id: String(data.id),
      farmId: String(data.farm_id),
      title: String(data.title),
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
    };
  }

  const assistantVisuals = parseGandeoBotVisualBlocks(input.assistantVisuals);
  const { error: msgError } = await supabase.from('gandino_messages').insert([
    {
      conversation_id: conversation.id,
      farm_id: input.farmId,
      user_id: userId,
      role: 'user',
      content: input.userContent.slice(0, 24_000),
      visuals: null,
    },
    {
      conversation_id: conversation.id,
      farm_id: input.farmId,
      user_id: userId,
      role: 'assistant',
      content: input.assistantContent.slice(0, 24_000),
      visuals: assistantVisuals.length > 0 ? assistantVisuals : null,
    },
  ]);

  if (msgError) {
    if (isMissingTableError(msgError)) return { conversation: null, unavailable: true };
    throw new Error(msgError.message);
  }

  return { conversation };
}

export async function deleteGandinoConversation(
  conversationId: string,
  farmId: string,
): Promise<{ ok: boolean; unavailable?: boolean }> {
  const { supabase, userId } = await assertUserAndFarm(farmId);
  const { error } = await supabase
    .from('gandino_conversations')
    .delete()
    .eq('id', conversationId)
    .eq('farm_id', farmId)
    .eq('user_id', userId);

  if (error) {
    if (isMissingTableError(error)) return { ok: true, unavailable: true };
    throw new Error(error.message);
  }
  return { ok: true };
}
