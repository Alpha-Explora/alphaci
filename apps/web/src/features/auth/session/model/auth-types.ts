import type { SpecialAccess } from '@/shared/api/special-access';

export type SubscriptionPlan = 'free' | 'pro';
export type SubscriptionStatus = 'inactive' | 'active' | 'canceled';
export type SubscriptionProvider = 'mock' | 'supabase' | 'manual' | 'paymongo';
export type PlatformRole = 'super_admin';
export type AppRole = 'admin' | 'lead' | 'qa' | 'member';
export type AppRoleSource = 'github_team' | 'manual';

export interface AuthSessionUser {
  id: string;
  login: string;
  name?: string;
  avatarUrl?: string;
  email?: string;
  onboardingCompleted: boolean;
  isInternal: boolean;
}

export interface AuthSubscription {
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

/**
 * Stable session facts exposed to feature ViewModels and Views: a signed-in
 * user, their plan and their roles. The session ViewModel holds one only
 * while signed in, and null otherwise.
 */
export interface AuthSession {
  authenticated: true;
  user: AuthSessionUser;
  subscription: AuthSubscription;
  /** null for ordinary users. */
  platformRole: PlatformRole | null;
  appRole: AppRole;
  appRoleSource: AppRoleSource;
  /** Admin-granted extras on top of appRole; empty when none. */
  specialAccess: SpecialAccess[];
}
