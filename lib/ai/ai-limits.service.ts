function unlimitedLimit() {
  return { allowed: true, currentCount: 0, remaining: null, limit: null, resetAt: null, isUnlimited: true, unavailable: false };
}

export async function checkChatbotRateLimit(userId: string) {
  if (!userId) throw new Error('local_user_required');
  return unlimitedLimit();
}
export const getChatbotRemainingLimit = checkChatbotRateLimit;
export function filterThinkingTags(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>\n?/g, '').trim();
}
