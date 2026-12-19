import { createHash } from 'node:crypto';

import { createAdminClient } from '@/lib/supabase/admin';

type RateLimitAction =
  | 'auth.send_code'
  | 'auth.verify_code'
  | 'auth.qa_login'
  | 'ai.chat'
  | 'ai.audio'
  | 'gandino.draft.confirm'
  | 'document.upload'
  | 'document.analyze'
  | 'document.export_zip'
  | 'animal.write'
  | 'feed.write'
  | 'document.animals'
  | 'transaction.create'
  | 'transaction.allocate_animals'
  | 'production_cost.profile.save'
  | 'production_cost.entry.create'
  | 'subsidy.match.update'
  | 'subsidy.newsletter.update'
  | 'support.report'
  | 'financial.report'
  | 'ai.report_builder'
  | 'reports.operational.export'
  | 'reports.operational.preview'
  | 'mcp.connection'
  | 'mcp.request'
  | 'billing.checkout'
  | 'billing.portal'
  | 'calendar.feed'
  | 'email.inbound'
  | 'email.invite'
  | 'email.invite.resend'
  | 'telegram.webhook'
  | 'app.activity'
  | 'analytics.event'
  | 'pasture.geocode';

type RateLimitConfig = {
  limit: number;
  windowSeconds: number;
};

type RateLimitInput = {
  action: RateLimitAction;
  identifiers: Array<string | null | undefined>;
  config?: RateLimitConfig;
};

const defaultLimits: Record<RateLimitAction, RateLimitConfig> = {
  'auth.send_code': { limit: 5, windowSeconds: 15 * 60 },
  'auth.verify_code': { limit: 10, windowSeconds: 15 * 60 },
  'auth.qa_login': { limit: 5, windowSeconds: 15 * 60 },
  'gandino.draft.confirm': { limit: 240, windowSeconds: 60 * 60 },
  'ai.audio': { limit: 20, windowSeconds: 60 * 60 },
  'ai.chat': { limit: 60, windowSeconds: 60 * 60 },
  'document.upload': { limit: 30, windowSeconds: 60 * 60 },
  'document.analyze': { limit: 20, windowSeconds: 60 * 60 },
  'document.export_zip': { limit: 10, windowSeconds: 60 * 60 },
  'animal.write': { limit: 60, windowSeconds: 60 * 60 },
  'feed.write': { limit: 60, windowSeconds: 60 * 60 },
  'document.animals': { limit: 60, windowSeconds: 60 * 60 },
  'transaction.create': { limit: 60, windowSeconds: 60 * 60 },
  'transaction.allocate_animals': { limit: 60, windowSeconds: 60 * 60 },
  'production_cost.profile.save': { limit: 30, windowSeconds: 60 * 60 },
  'production_cost.entry.create': { limit: 60, windowSeconds: 60 * 60 },
  'subsidy.match.update': { limit: 60, windowSeconds: 60 },
  'subsidy.newsletter.update': { limit: 10, windowSeconds: 60 * 60 },
  'support.report': { limit: 8, windowSeconds: 60 * 60 },
  'financial.report': { limit: 10, windowSeconds: 60 * 60 },
  'ai.report_builder': { limit: 20, windowSeconds: 60 * 60 },
  'reports.operational.export': { limit: 30, windowSeconds: 60 * 60 },
  'reports.operational.preview': { limit: 60, windowSeconds: 60 * 60 },
  'mcp.connection': { limit: 10, windowSeconds: 60 * 60 },
  'mcp.request': { limit: 1000, windowSeconds: 60 * 60 },
  'billing.checkout': { limit: 8, windowSeconds: 60 * 60 },
  'billing.portal': { limit: 15, windowSeconds: 60 * 60 },
  'calendar.feed': { limit: 60, windowSeconds: 60 * 60 },
  'email.inbound': { limit: 30, windowSeconds: 60 * 60 },
  'email.invite': { limit: 10, windowSeconds: 60 * 60 },
  'email.invite.resend': { limit: 10, windowSeconds: 60 * 60 },
  'telegram.webhook': { limit: 120, windowSeconds: 60 },
  'app.activity': { limit: 120, windowSeconds: 60 * 60 },
  'analytics.event': { limit: 180, windowSeconds: 60 },
  'pasture.geocode': { limit: 30, windowSeconds: 60 },
};

export class RateLimitUnavailableError extends Error {
  readonly action: RateLimitAction;

  constructor(action: RateLimitAction) {
    super('rate_limit_unavailable');
    this.name = 'RateLimitUnavailableError';
    this.action = action;
  }
}

function getKeyHash(action: RateLimitAction, identifiers: Array<string | null | undefined>) {
  const key = identifiers
    .map((identifier) => String(identifier ?? '').trim().toLowerCase())
    .filter(Boolean)
    .join(':');

  return createHash('sha256')
    .update(`${action}:${key || 'anonymous'}`)
    .digest('hex');
}

export function getClientIp(headers: Headers) {
  const forwardedFor = headers.get('x-forwarded-for');

  if (forwardedFor) {
    return forwardedFor.split(',')[0]?.trim() || 'unknown';
  }

  return (
    headers.get('x-real-ip') ||
    headers.get('cf-connecting-ip') ||
    headers.get('x-vercel-forwarded-for') ||
    'unknown'
  );
}

export async function enforceRateLimit({
  action,
  identifiers,
  config = defaultLimits[action],
}: RateLimitInput) {
  const keyHash = getKeyHash(action, identifiers);

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .rpc('check_rate_limit', {
        p_key_hash: keyHash,
        p_action: action,
        p_limit: config.limit,
        p_window_seconds: config.windowSeconds,
      })
      .single();

    if (error) {
      throw error;
    }

    const result = data as {
      allowed: boolean;
      current_count: number;
      reset_at: string;
    };

    if (!result.allowed) {
      if (process.env.NODE_ENV === 'development') {
        console.warn('[gandeo:rate-limit] blocked', {
          action,
          currentCount: result.current_count,
          resetAt: result.reset_at,
        });
      }

      throw new Error('rate_limited');
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'rate_limited') {
      throw error;
    }

    console.warn('[gandeo:rate-limit] unavailable', {
      action,
      error: error instanceof Error ? error.message : 'unknown_error',
    });

    throw new RateLimitUnavailableError(action);
  }
}
