import type { SpecialAccess } from './special-access.js';

export type SubscriptionPlan = 'free' | 'pro';

export type SubscriptionStatus = 'inactive' | 'active' | 'canceled';

export type SubscriptionProvider = 'mock' | 'supabase' | 'manual' | 'paymongo';

export interface SubscriptionInfo {
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  provider: SubscriptionProvider;
  updatedAt: string;
  planCode?: string;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  cancelAtPeriodEnd?: boolean;
  amountPhp?: number;
  interval?: 'month' | 'year';
}

export interface SubscriptionResponse {
  subscription: SubscriptionInfo;
}

export interface SessionUser {
  id: string;
  login: string;
  name?: string;
  chosenName?: string;
  avatarUrl?: string;
  email?: string;
  onboardingCompleted: boolean;
  isInternal: boolean;
}

export interface PersonNameEntry {
  login: string;
  name: string;
}

export interface UpdateProfileRequest {
  name: string | null;
}

export interface UpdateProfileResponse {
  user: SessionUser;
}

export type PlatformRole = 'super_admin';

export type AppRole = 'admin' | 'lead' | 'qa' | 'member';

export type AppRoleSource = 'github_team' | 'manual';

export interface AuthMeResponse {
  authenticated: true;
  user: SessionUser;
  subscription: SubscriptionInfo;
  platformRole: PlatformRole | null;
  appRole: AppRole;
  appRoleSource: AppRoleSource;
  specialAccess: SpecialAccess[];
}

export interface PendingArchivedAccount {
  pending: true;
  login: string;
  archivedAt: string;
  purgeAt: string;
  retentionDays: number;
}

export type PendingAccountResponse =
  PendingArchivedAccount | { pending: false };
