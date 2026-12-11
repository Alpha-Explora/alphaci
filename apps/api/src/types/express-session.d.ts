import 'express-session';

import type { SessionUser } from '#kernel/auth/session-user.interface';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    tenantId?: string;
    user?: SessionUser;
    oauthState?: string;
    oauthReturnTo?: string;
    oauthProvider?: 'github' | 'google';
    githubAccessToken?: string;
    pendingArchived?: {
      githubUserId: string;
      login: string;
      name?: string;
      email?: string;
      avatarUrl?: string;
      accessToken: string;
      isInternal: boolean | null;
    };
  }
}
