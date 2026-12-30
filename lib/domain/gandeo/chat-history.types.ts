import type { GandeoBotVisualBlock } from '@/lib/ai/gandeo-bot-visuals';

export type GandinoConversationSummary = {
  id: string;
  farmId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
};

export type GandinoStoredMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  visuals?: GandeoBotVisualBlock[];
  createdAt: string;
};

export function deriveConversationTitle(firstUserMessage: string, fallback = 'Nueva conversación'): string {
  const cleaned = firstUserMessage.replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  if (cleaned.length <= 68) return cleaned;
  return `${cleaned.slice(0, 65).trimEnd()}…`;
}
