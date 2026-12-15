// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Alerts Domain Types — Notificaciones y recordatorios
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type AlertType = 'treatment' | 'vaccination' | 'birth' | 'heat' | 'weight' | 'feed' | 'document' | 'custom';
export type AlertCategory = 'health' | 'reproduction' | 'nutrition' | 'administration' | 'other';
export type AlertPriority = 'low' | 'medium' | 'high' | 'urgent';

export type Alert = {
  id: string;
  farmId: string;
  type: AlertType;
  category: AlertCategory;
  title: string;
  description: string | null;
  messageKey: SystemMessageKey | null;
  messageParams: SystemMessageParams;
  referenceType: string | null;
  referenceId: string | null;
  dueDate: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  priority: AlertPriority;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type CreateAlertInput = {
  type: AlertType;
  category: AlertCategory;
  title: string;
  description?: string;
  messageKey?: SystemMessageKey;
  messageParams?: SystemMessageParams;
  referenceType?: string;
  referenceId?: string;
  dueDate?: string;
  priority?: AlertPriority;
};

export type UpdateAlertInput = Partial<CreateAlertInput> & {
  resolvedAt?: string | null;
};

export type AlertSummary = {
  totalUnresolved: number;
  urgentCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  byCategory: Record<string, number>;
};
import type { SystemMessageKey, SystemMessageParams } from '@/lib/domain/notifications/system-message-copy';
