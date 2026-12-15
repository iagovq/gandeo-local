export type SyncStatus = 'offline' | 'pending' | 'syncing' | 'synced' | 'idle' | 'error';

export const SYNC_ICON_NAMES = {
  offline: 'cloud-off',
  pending: 'cloud-off',
  syncing: 'arrow-up',
  synced: 'check',
  error: 'alert-circle',
  idle: null,
} as const;

export function deriveSyncStatus(input: {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  hasError: boolean;
  showSynced: boolean;
}): SyncStatus {
  if (!input.isOnline) return 'offline';
  if (input.isSyncing) return 'syncing';
  if (input.showSynced) return 'synced';
  if (input.hasError && input.pendingCount > 0) return 'error';
  if (input.pendingCount > 0) return 'pending';
  return 'idle';
}
