import type { SessionUser } from '#kernel/auth/session-user.interface';

export interface SessionUserLookup {
  findSessionUser(userId: string): Promise<SessionUser | null>;
  findActiveSessionUser(userId: string): Promise<SessionUser | null>;
}

export const SESSION_USER_LOOKUP = Symbol('SESSION_USER_LOOKUP');
