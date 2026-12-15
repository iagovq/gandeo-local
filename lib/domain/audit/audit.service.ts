import type { AuditActorType, AuditEvent, AuditEventInput } from '@/lib/domain/audit/audit.types';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

type AuditEventRow = {
  id: string;
  farm_id: string;
  actor_user_id: string | null;
  actor_type: AuditActorType;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

function mapAuditEvent(row: AuditEventRow): AuditEvent {
  return {
    id: row.id,
    farmId: row.farm_id,
    actorUserId: row.actor_user_id,
    actorType: row.actor_type,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    metadata: row.metadata,
    createdAt: row.created_at,
  };
}

function sanitizeMetadata(metadata: Record<string, unknown> = {}) {
  return Object.fromEntries(
    Object.entries(metadata).filter(([, value]) => {
      if (value === undefined) {
        return false;
      }

      if (typeof value === 'string') {
        return value.length <= 500;
      }

      return true;
    }),
  );
}

export async function recordAuditEvent(input: AuditEventInput) {
  try {
    const supabase = await createClient();
    const actorType = input.actorType ?? 'user';
    let actorUserId = input.actorUserId ?? null;

    if (!actorUserId && actorType === 'user') {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      actorUserId = user?.id ?? null;
    }

    const { error } = await supabase
      .from('audit_events')
      .insert({
        farm_id: input.farmId,
        actor_user_id: actorUserId,
        actor_type: actorType,
        action: input.action,
        entity_type: input.entityType,
        entity_id: input.entityId ?? null,
        metadata: sanitizeMetadata(input.metadata),
      });

    if (error) {
      throw error;
    }
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.warn('[gandeo:audit] event_not_recorded', {
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        error: error instanceof Error ? error.message : 'unknown_error',
      });
    }
  }
}

export async function recordAuditEventAdmin(input: AuditEventInput) {
  try {
    const supabase = createAdminClient();
    const { error } = await supabase
      .from('audit_events')
      .insert({
        farm_id: input.farmId,
        actor_user_id: input.actorUserId ?? null,
        actor_type: input.actorType ?? 'system',
        action: input.action,
        entity_type: input.entityType,
        entity_id: input.entityId ?? null,
        metadata: sanitizeMetadata(input.metadata),
      });

    if (error) {
      throw error;
    }
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.warn('[gandeo:audit] admin_event_not_recorded', {
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        error: error instanceof Error ? error.message : 'unknown_error',
      });
    }
  }
}

export async function getAuditEventsForFarm(farmId: string, limit = 80) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('audit_events')
    .select('id,farm_id,actor_user_id,actor_type,action,entity_type,entity_id,metadata,created_at')
    .eq('farm_id', farmId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as AuditEventRow[]).map(mapAuditEvent);
}
