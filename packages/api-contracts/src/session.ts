import type { SpecialAccess } from './special-access.js';

/**
 * The signed-in session and the caller's plan.
 *
 * GET /auth/me returns AuthMeResponse: the user with their roles and
 * subscription. Without a session it answers 401, which a client reads as
 * signed out. GET /subscription/me returns SubscriptionResponse.
 */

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
  avatarUrl?: string;
  email?: string;
  onboardingCompleted: boolean;
  /**
   * A member of the internal company GitHub org. Internal users bypass the
   * subscription gate.
   */
  isInternal: boolean;
}

/** Set for platform admins; gates the /admin surface. */
export type PlatformRole = 'super_admin';

/** Global hierarchy role: the single source of truth for create capabilities. */
export type AppRole = 'admin' | 'lead' | 'qa' | 'member';

/**
 * Where `appRole` came from. `github_team` follows the GitHub org teams and
 * can change on the next sign-in; `manual` was pinned by an admin in the
 * Console, and automatic sync skips that user.
 */
export type AppRoleSource = 'github_team' | 'manual';

export interface AuthMeResponse {
  authenticated: true;
  user: SessionUser;
  subscription: SubscriptionInfo;
  /** null for ordinary users. */
  platformRole: PlatformRole | null;
  /**
   * The effective role: `admin` for any platform admin, whatever their
   * stored role, because every API gate treats them as one.
   */
  appRole: AppRole;
  appRoleSource: AppRoleSource;
  /** Admin-granted extras on top of `appRole`; empty when none. */
  specialAccess: SpecialAccess[];
}

/**
 * An archived account the last GitHub sign-in matched, offered for restore
 * (GET /auth/account/pending, which needs no session).
 */
export interface PendingArchivedAccount {
  pending: true;
  login: string;
  archivedAt: string;
  /** When the archived account is deleted for good. */
  purgeAt: string;
  retentionDays: number;
}

export type PendingAccountResponse =
  PendingArchivedAccount | { pending: false };
