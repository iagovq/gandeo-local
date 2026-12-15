import type { FarmProductionSettings } from '@/lib/domain/production-profile/production-profile.types';

export type FarmRole = 'owner' | 'admin' | 'member' | 'viewer';

export type FarmType = 'beef_cattle' | 'dairy_cattle';

export interface Farm {
  id: string;
  name: string;
  rega: string | null;
  province: string | null;
  provinceCode?: string | null;
  municipality: string | null;
  municipalityCode?: string | null;
  islandCode?: string | null;
  farmType: FarmType;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface FarmMember {
  id: string;
  farmId: string;
  userId: string;
  role: FarmRole;
  createdAt: string;
}

export interface FarmMemberWithProfile extends FarmMember {
  email: string | null;
  fullName: string | null;
}

export type FarmInvitationRole = Exclude<FarmRole, 'owner'>;

export type FarmInvitationStatus = 'pending' | 'accepted' | 'revoked';

export interface FarmInvitation {
  id: string;
  farmId: string;
  email: string;
  role: FarmInvitationRole;
  status: FarmInvitationStatus;
  invitedBy: string;
  acceptedBy: string | null;
  createdAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  expiresAt: string;
}

export interface FarmInvitationDelivery extends FarmInvitation {
  farmName: string;
  inviterName: string;
}

export interface InviteFarmMemberInput {
  farmId: string;
  email: string;
  role: FarmInvitationRole;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string | null;
  preferredLocale: Locale;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFarmInput {
  name: string;
  rega: string;
  farmType?: FarmType;
  dairyProcessingEnabled?: boolean;
  province?: string;
  provinceCode?: string | null;
  municipality?: string;
  municipalityCode?: string | null;
  islandCode?: string | null;
}

export interface UpdateFarmInput extends CreateFarmInput {
  farmId: string;
}

export interface ChangeFarmProductionTypeInput {
  farmId: string;
  farmType: FarmType;
  dairyProcessingEnabled: boolean;
  impactConfirmed: boolean;
}

export interface CurrentUserFarm extends Farm {
  role: FarmRole;
  supportMode?: boolean;
}

export interface DeletedFarm {
  id: string;
  name: string;
  deletedAt: string;
  purgeAfter: string;
}

export interface TrashFarmInput {
  farmId: string;
  confirmationName: string;
}

export interface FarmWorkspaceOverview {
  farm: CurrentUserFarm;
  productionSettings: FarmProductionSettings;
  members: FarmMemberWithProfile[];
  pendingInvitations: FarmInvitation[];
  stats: {
    animalsTotal: number;
    animalsActive: number;
    femalesActive: number;
    malesActive: number;
    documentsTotal: number;
    documentsPendingReview: number;
    documentsConfirmed: number;
    transactionsTotal: number;
    transactionsConfirmed: number;
    incomeMonth: number;
    expensesMonth: number;
    balanceMonth: number;
    unresolvedAlerts: number;
    urgentAlerts: number;
  };
  lastActivityAt: string | null;
}
import type { Locale } from '@/lib/i18n/config';
