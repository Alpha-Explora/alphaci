import type { AuthSession } from './auth-types';

export function isInternalUser(
  session: AuthSession | null | undefined,
): boolean {
  return Boolean(session?.authenticated && session.user?.isInternal);
}

export function isGuest(session: AuthSession | null | undefined): boolean {
  return !session?.authenticated;
}

export function getAuthenticatedRedirectPath(
  session: AuthSession | null | undefined,
  nextPath: string,
): string | null {
  if (!session?.authenticated) return null;
  return nextPath;
}
