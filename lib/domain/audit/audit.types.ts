export const auditActorTypes = ['user', 'system', 'telegram'] as const;

export type AuditActorType = (typeof auditActorTypes)[number];

export type AuditEventInput = {
  farmId: string;
  actorUserId?: string | null;
  actorType?: AuditActorType;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
};

export type AuditEvent = {
  id: string;
  farmId: string;
  actorUserId: string | null;
  actorType: AuditActorType;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
};
