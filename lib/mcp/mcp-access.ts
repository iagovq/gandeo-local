import type { FarmRole } from '@/lib/domain/farms/farm.types';

export type McpAccessLevel = 'read' | 'write' | 'admin';

const accessRank: Record<McpAccessLevel, number> = {
  read: 1,
  write: 2,
  admin: 3,
};

const maximumAccessByRole: Record<FarmRole, McpAccessLevel | null> = {
  owner: 'admin',
  admin: 'admin',
  member: 'read',
  viewer: null,
};

export function getEffectiveMcpAccessLevel(
  role: FarmRole,
  storedAccessLevel: McpAccessLevel,
): McpAccessLevel | null {
  const maximum = maximumAccessByRole[role];
  if (!maximum) return null;
  return accessRank[storedAccessLevel] <= accessRank[maximum]
    ? storedAccessLevel
    : maximum;
}
