import { ApiError } from '@/shared/api/request';
import { parseSpecialAccess } from '@/shared/api/special-access';
import {
  createGitHubLoginUrl as createLoginUrl,
  completeOnboarding as requestCompleteOnboarding,
  devQuickLogin as requestDevQuickLogin,
  deleteAccount as requestDeleteAccount,
  getAuthSession as fetchAuthSession,
  getPendingAccount as fetchPendingAccount,
  logout as requestLogout,
  restoreAccount as requestRestoreAccount,
  startFreshAccount as requestStartFreshAccount,
  updateProfile as requestUpdateProfile,
  warmupBackend as requestWarmupBackend,
} from '@/features/auth/session/data/auth-api';
import type {
  AuthMeResponse,
  PendingAccountResponse,
} from '@/shared/api/contracts';

import type { AuthSession, AuthSessionUser } from '../model/auth-types';
import type { PendingAccount } from '../model/pending-account';

function mapSession(dto: AuthMeResponse): AuthSession {
  return {
    authenticated: true,
    user: { ...dto.user },
    subscription: { ...dto.subscription },
    platformRole: dto.platformRole,
    appRole: dto.appRole,
    appRoleSource: dto.appRoleSource,
    specialAccess: parseSpecialAccess(dto.specialAccess),
  };
}

function mapPendingAccount(dto: PendingAccountResponse): PendingAccount {
  if (!dto.pending) return { pending: false };
  return {
    pending: dto.pending,
    login: dto.login,
    archivedAt: dto.archivedAt,
    purgeAt: dto.purgeAt,
    retentionDays: dto.retentionDays,
  };
}

export async function getCurrentSession(): Promise<AuthSession> {
  return mapSession(await fetchAuthSession());
}

export async function updateName(
  name: string | null,
): Promise<AuthSessionUser> {
  return (await requestUpdateProfile(name)).user;
}

export async function devQuickLogin(): Promise<void> {
  await requestDevQuickLogin();
}

export async function signOut(): Promise<void> {
  await requestLogout();
}

export async function completeOnboarding(): Promise<void> {
  await requestCompleteOnboarding();
}

export async function deleteAccount(): Promise<void> {
  await requestDeleteAccount();
}

export async function getPendingAccount(): Promise<PendingAccount> {
  return mapPendingAccount(await fetchPendingAccount());
}

export async function restoreAccount(): Promise<void> {
  await requestRestoreAccount();
}

export async function startFreshAccount(): Promise<void> {
  await requestStartFreshAccount();
}

export const createGitHubLoginUrl = createLoginUrl;
export const warmupBackend = requestWarmupBackend;

export function isAuthApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function authErrorStatus(error: unknown): number | null {
  return isAuthApiError(error) ? error.status : null;
}
