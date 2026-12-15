import type { FarmRole } from '@/lib/domain/farms/farm.types';

export type FarmCapabilities = Readonly<{
  canReadFarmData: boolean;
  canEditFarmData: boolean;
  canDeleteFarmData: boolean;
  canEditFarmSettings: boolean;
  canManageMembers: boolean;
  canCreateReadMcpKey: boolean;
  canCreateWriteMcpKey: boolean;
  canTrashFarm: boolean;
}>;

const capabilitiesByRole: Readonly<Record<FarmRole, FarmCapabilities>> = Object.freeze({
  owner: Object.freeze({
    canReadFarmData: true,
    canEditFarmData: true,
    canDeleteFarmData: true,
    canEditFarmSettings: true,
    canManageMembers: true,
    canCreateReadMcpKey: true,
    canCreateWriteMcpKey: true,
    canTrashFarm: true,
  }),
  admin: Object.freeze({
    canReadFarmData: true,
    canEditFarmData: true,
    canDeleteFarmData: true,
    canEditFarmSettings: true,
    canManageMembers: true,
    canCreateReadMcpKey: true,
    canCreateWriteMcpKey: true,
    canTrashFarm: false,
  }),
  member: Object.freeze({
    canReadFarmData: true,
    canEditFarmData: true,
    canDeleteFarmData: false,
    canEditFarmSettings: false,
    canManageMembers: false,
    canCreateReadMcpKey: true,
    canCreateWriteMcpKey: false,
    canTrashFarm: false,
  }),
  viewer: Object.freeze({
    canReadFarmData: true,
    canEditFarmData: false,
    canDeleteFarmData: false,
    canEditFarmSettings: false,
    canManageMembers: false,
    canCreateReadMcpKey: false,
    canCreateWriteMcpKey: false,
    canTrashFarm: false,
  }),
});

export function getFarmCapabilities(role: FarmRole): FarmCapabilities {
  return capabilitiesByRole[role];
}

export function canRoleCreateMcpAccess(
  role: FarmRole,
  accessLevel: 'read' | 'write' | 'admin',
) {
  const capabilities = getFarmCapabilities(role);
  return accessLevel === 'read'
    ? capabilities.canCreateReadMcpKey
    : capabilities.canCreateWriteMcpKey;
}
