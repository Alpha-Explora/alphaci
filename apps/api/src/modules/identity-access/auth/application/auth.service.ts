import { randomInt, randomUUID } from 'node:crypto';

import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

import type { AppConfig } from '#kernel/config/app.config';
import type { SessionUser } from '#kernel/auth/session-user.interface';
import {
  GITHUB_TEAM_ROLE_PORT,
  type GithubTeamRolePort,
} from '#kernel/ports/github-team-role.port';
import { OAuthStateRepository } from '../infrastructure/oauth-state.repository';
import {
  resolveInternalMembershipGate,
  unauthorizedAuthRedirect,
  type OrgMembershipCheck,
  type UnauthorizedAuthReason,
} from './oauth-callback.helpers';
import {
  SUBSCRIPTION_BOOTSTRAP,
  type SubscriptionBootstrapPort,
} from '#kernel/ports/subscription-bootstrap.port';
import { badRequest, unauthorized } from '#kernel/http/coded-errors';
import {
  CHOSEN_NAME_MAX,
  cleanChosenName,
  isUsableName,
} from '../domain/chosen-name.rules';
import { UsersRepository } from '../infrastructure/users.repository';
import { DEV_QUICK_LOGIN_FIXTURE } from './dev-quick-login.fixture';

interface GitHubTokenResponse {
  access_token?: string;
  error?: string;
}

interface GitHubUserResponse {
  id: number;
  login: string;
  name?: string;
  avatar_url?: string;
  email?: string;
}

interface GitHubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
}

interface GitHubNormalizedUser {
  githubUserId: string;
  login: string;
  name?: string;
  avatarUrl?: string;
  email?: string;
}

type AccountState =
  | { kind: 'active' | 'new'; user: SessionUser; accessToken: string }
  | {
      kind: 'archived';
      profile: GitHubNormalizedUser;
      accessToken: string;
      isInternal: boolean | null;
    }
  | {
      kind: 'unauthorized';
      login: string;
      reason: UnauthorizedAuthReason;
    };

import type { PendingArchivedAccount as PendingAccountInfo } from '@alphaci/api-contracts';

export type {
  PendingAccountResponse,
  PendingArchivedAccount as PendingAccountInfo,
} from '@alphaci/api-contracts';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly config: AppConfig;
  private readonly returnToOrigins: Set<string>;
  private readonly returnToOriginPatterns: RegExp[];

  constructor(
    private readonly configService: ConfigService,
    private readonly usersRepository: UsersRepository,
    @Inject(SUBSCRIPTION_BOOTSTRAP)
    private readonly subscriptionsRepository: SubscriptionBootstrapPort,
    private readonly oauthStateRepository: OAuthStateRepository,
    @Inject(GITHUB_TEAM_ROLE_PORT)
    private readonly githubTeamRoleService: GithubTeamRolePort,
  ) {
    this.config = this.configService.getOrThrow<AppConfig>('app');
    this.returnToOrigins = this.buildReturnToOrigins(
      this.config.frontendUrl,
      this.configService.get<string>('ALLOWED_ORIGINS'),
    );
    this.returnToOriginPatterns = this.buildReturnToOriginPatterns(
      this.configService.get<string>('ALLOWED_ORIGIN_PATTERNS'),
    );
  }

  async startGitHubAuth(request: Request, returnTo?: string): Promise<string> {
    const safeReturnTo = this.normalizeReturnTo(returnTo);

    if (!this.hasGitHubCredentials()) {
      return this.withQuery(safeReturnTo, 'auth', 'unavailable');
    }

    try {
      const state = randomUUID();

      await this.oauthStateRepository.save(state, safeReturnTo, 'github');

      if (randomInt(100) < 5) {
        void this.oauthStateRepository.pruneExpired();
      }

      return this.buildGitHubAuthorizationUrl(state);
    } catch (err) {
      this.logger.error(
        `OAuth start failed: ${err instanceof Error ? err.message : String(err)}`,
        err instanceof Error ? err.stack : undefined,
      );
      return this.withQuery(safeReturnTo, 'auth', 'failed');
    }
  }

  async handleGitHubCallback(
    request: Request,
    code?: string,
    state?: string,
  ): Promise<string> {
    return this.handleOAuthProviderCallback(request, code, state);
  }

  async devQuickLogin(request: Request): Promise<void> {
    this.assertDevQuickLoginEnabled();

    const existing =
      await this.usersRepository.findByGithubUserIdIncludingArchived(
        DEV_QUICK_LOGIN_FIXTURE.githubUserId,
      );

    const user =
      existing !== null && existing.archivedAt !== null
        ? await this.usersRepository.restoreByGithubUserId(
            DEV_QUICK_LOGIN_FIXTURE.githubUserId,
            false,
          )
        : await this.usersRepository.upsertGitHubUser({
            ...DEV_QUICK_LOGIN_FIXTURE,
            isInternal: false,
            seedAppRole: 'member',
          });

    await this.subscriptionsRepository.ensureDefaultFreeSubscription(user.id);
    await this.establishSession(request, user);
    await this.saveSession(request);
  }

  async deleteAccount(request: Request): Promise<void> {
    const userId = request.session.userId ?? request.session.user?.id;
    if (!userId) {
      return;
    }

    await this.usersRepository.archiveById(userId);

    await new Promise<void>((resolve, reject) => {
      request.session.destroy((error) => {
        if (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
          return;
        }
        resolve();
      });
    });
  }

  async logout(request: Request): Promise<void> {
    delete request.session.githubAccessToken;
    await new Promise<void>((resolve, reject) => {
      request.session.destroy((error) => {
        if (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
          return;
        }

        resolve();
      });
    });
  }

  async getSessionUser(request: Request): Promise<SessionUser | null> {
    if (request.session.user) {
      return request.session.user;
    }

    if (!request.session.userId) {
      return null;
    }

    const user = await this.usersRepository.findById(request.session.userId);
    if (user) {
      request.session.user = user;
      request.session.userId = user.id;
    }

    return user;
  }

  async completeOnboarding(request: Request): Promise<void> {
    const user = await this.getSessionUser(request);
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    await this.usersRepository.markOnboardingComplete(user.id);
    if (request.session.user) {
      request.session.user.onboardingCompleted = true;
    }
    await this.saveSession(request);
  }

  async updateName(
    request: Request,
    typed: string | null,
  ): Promise<SessionUser> {
    const user = await this.getSessionUser(request);
    if (!user)
      throw unauthorized('AUTHENTICATION_REQUIRED', 'Authentication required');
    const name = cleanChosenName(typed);
    if (name && !isUsableName(name))
      throw badRequest(
        'PROFILE_NAME_INVALID',
        `A name has at least one letter and at most ${String(CHOSEN_NAME_MAX)} characters.`,
      );
    const saved = await this.usersRepository.setChosenName(user.id, name);
    if (!saved)
      throw unauthorized('AUTHENTICATION_REQUIRED', 'Authentication required');
    request.session.user = saved;
    await this.saveSession(request);
    return saved;
  }

  async getPendingArchivedAccount(
    request: Request,
  ): Promise<PendingAccountInfo | { pending: false }> {
    const pending = request.session.pendingArchived;
    if (!pending) {
      return { pending: false };
    }

    const row = await this.usersRepository.findByGithubUserIdIncludingArchived(
      pending.githubUserId,
    );

    const archivedAt = row?.archivedAt ?? null;
    if (!archivedAt) {
      return { pending: false };
    }

    const retentionDays = this.config.archivedAccountRetentionDays;
    const archivedDate = new Date(archivedAt);
    const purgeAt = new Date(archivedDate);
    purgeAt.setDate(purgeAt.getDate() + retentionDays);

    return {
      pending: true,
      login: pending.login,
      archivedAt,
      purgeAt: purgeAt.toISOString(),
      retentionDays,
    };
  }

  async restoreArchivedAccount(request: Request): Promise<void> {
    const pending = request.session.pendingArchived;
    if (!pending) {
      throw new UnauthorizedException(
        'No pending archived account in this session',
      );
    }

    const restoredUser = await this.usersRepository.restoreByGithubUserId(
      pending.githubUserId,
      pending.isInternal,
    );

    await this.establishSession(request, restoredUser);
    request.session.githubAccessToken = pending.accessToken;
    delete request.session.pendingArchived;

    await this.saveSession(request);
  }

  async startFreshAccount(request: Request): Promise<void> {
    const pending = request.session.pendingArchived;
    if (!pending) {
      throw new UnauthorizedException(
        'No pending archived account in this session',
      );
    }

    await this.usersRepository.hardDeleteByGithubUserId(pending.githubUserId);

    const newUser = await this.usersRepository.upsertGitHubUser({
      githubUserId: pending.githubUserId,
      login: pending.login,
      ...(pending.name !== undefined && { name: pending.name }),
      ...(pending.email !== undefined && { email: pending.email }),
      ...(pending.avatarUrl !== undefined && { avatarUrl: pending.avatarUrl }),
      isInternal: pending.isInternal,
    });

    await this.subscriptionsRepository.ensureDefaultFreeSubscription(
      newUser.id,
    );
    await this.establishSession(request, newUser);
    request.session.githubAccessToken = pending.accessToken;
    delete request.session.pendingArchived;

    await this.saveSession(request);
  }

  private async handleOAuthProviderCallback(
    request: Request,
    code?: string,
    state?: string,
  ): Promise<string> {
    const fallbackReturnTo = `${this.config.frontendUrl}/auth/callback`;

    try {
      return await this.completeOAuthCallback(
        request,
        code,
        state,
        fallbackReturnTo,
      );
    } catch (err) {
      this.logger.error(
        `OAuth callback failed: ${err instanceof Error ? err.message : String(err)}`,
        err instanceof Error ? err.stack : undefined,
      );
      return this.withQuery(fallbackReturnTo, 'auth', 'failed');
    }
  }

  private async completeOAuthCallback(
    request: Request,
    code: string | undefined,
    state: string | undefined,
    fallbackReturnTo: string,
  ): Promise<string> {
    const oauthRecord =
      code && state
        ? await this.oauthStateRepository.findAndDelete(state)
        : null;

    const returnTo = oauthRecord?.returnTo ?? fallbackReturnTo;

    if (!code || !state || oauthRecord?.provider !== 'github') {
      return this.withQuery(returnTo, 'auth', 'invalid_state');
    }

    if (!this.hasGitHubCredentials()) {
      return this.withQuery(returnTo, 'auth', 'unavailable');
    }

    const accountState = await this.resolveAccountState(code);

    switch (accountState.kind) {
      case 'unauthorized':
        return this.applyUnauthorized(accountState, returnTo);
      case 'archived':
        return this.applyArchived(request, accountState, returnTo);
      case 'active':
      case 'new':
        return this.applyAuthenticated(request, accountState, returnTo);
    }
  }

  private applyUnauthorized(
    accountState: Extract<AccountState, { kind: 'unauthorized' }>,
    returnTo: string,
  ): string {
    this.logger.warn(
      `Blocked sign-in for "${accountState.login}" (GITHUB_INTERNAL_ORG gate, reason: ${accountState.reason}).`,
    );
    return unauthorizedAuthRedirect({
      returnTo,
      reason: accountState.reason,
      internalOrg: this.config.github.internalOrg,
      withQuery: (url, key, value) => this.withQuery(url, key, value),
    });
  }

  private async applyArchived(
    request: Request,
    accountState: Extract<AccountState, { kind: 'archived' }>,
    returnTo: string,
  ): Promise<string> {
    const { profile, accessToken, isInternal } = accountState;
    request.session.pendingArchived = {
      githubUserId: profile.githubUserId,
      login: profile.login,
      ...(profile.name !== undefined && { name: profile.name }),
      ...(profile.email !== undefined && { email: profile.email }),
      ...(profile.avatarUrl !== undefined && {
        avatarUrl: profile.avatarUrl,
      }),
      accessToken,
      isInternal,
    };

    await this.saveSession(request);

    return this.withQuery(returnTo, 'auth', 'archived_choice');
  }

  private async applyAuthenticated(
    request: Request,
    accountState: Extract<AccountState, { kind: 'active' | 'new' }>,
    returnTo: string,
  ): Promise<string> {
    const { user: persistedUser, accessToken } = accountState;
    await this.subscriptionsRepository.ensureDefaultFreeSubscription(
      persistedUser.id,
    );
    await this.establishSession(request, persistedUser);
    request.session.githubAccessToken = accessToken;
    await this.saveSession(request);

    return this.withQuery(returnTo, 'auth', 'success');
  }

  private saveSession(request: Request): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      request.session.save((err) => {
        if (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
          return;
        }
        resolve();
      });
    });
  }

  private async resolveAccountState(code: string): Promise<AccountState> {
    const accessToken = await this.exchangeCodeForGitHubToken(code);
    const profile = await this.fetchGitHubUser(accessToken);

    const membership = await this.checkInternalOrgMembership(accessToken);
    const membershipGate = resolveInternalMembershipGate({
      internalOrg: this.config.github.internalOrg,
      membership,
      login: profile.login,
    });
    if (membershipGate.kind === 'unauthorized') {
      return membershipGate;
    }
    const isInternal = membershipGate.isInternal;

    const existing =
      await this.usersRepository.findByGithubUserIdIncludingArchived(
        profile.githubUserId,
      );

    if (existing && existing.archivedAt !== null) {
      return { kind: 'archived', profile, accessToken, isInternal };
    }

    const isOrgOwner = existing
      ? false
      : (await this.resolveSeedAppRoleFromOrgOwnership(accessToken)) ===
        'admin';

    const seedAppRole = existing
      ? null
      : ((await this.githubTeamRoleService.resolveSeedRole(
          profile.login,
          accessToken,
          isOrgOwner,
        )) ?? (isOrgOwner ? 'admin' : 'member'));

    const user = await this.usersRepository.upsertGitHubUser({
      ...profile,
      isInternal,
      seedAppRole,
    });

    if (existing) {
      try {
        await this.githubTeamRoleService.syncRoleForUser({
          userId: user.id,
          login: profile.login,
          token: accessToken,
          trigger: 'login',
        });
      } catch (error) {
        this.logger.warn(
          `Team role sync failed for ${profile.login} at login: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    const kind = existing ? 'active' : 'new';
    return { kind, user, accessToken };
  }

  private async resolveSeedAppRoleFromOrgOwnership(
    accessToken: string,
  ): Promise<'admin' | 'member'> {
    const org = this.config.github.enforcedOrg?.trim();
    if (!org) {
      return 'member';
    }

    try {
      const response = await fetch(
        `https://api.github.com/user/memberships/orgs/${encodeURIComponent(org)}`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'cicd-workflow-product',
          },
        },
      );

      if (!response.ok) {
        this.logger.log(
          `Org ownership check for "${org}" returned ${String(response.status)}; seeding role 'member'.`,
        );
        return 'member';
      }

      const payload = (await response.json()) as {
        state?: string;
        role?: string;
      };
      if (payload.state === 'active' && payload.role === 'admin') {
        this.logger.log(
          `New user is an owner of "${org}"; seeding global role 'admin'.`,
        );
        return 'admin';
      }
      return 'member';
    } catch (err) {
      this.logger.warn(
        `Org ownership check for "${org}" failed: ${err instanceof Error ? err.message : String(err)}; seeding role 'member'.`,
      );
      return 'member';
    }
  }

  private async checkInternalOrgMembership(
    accessToken: string,
  ): Promise<OrgMembershipCheck> {
    const org = this.config.github.internalOrg;
    if (!org) {
      return 'not_member';
    }

    try {
      const response = await fetch(
        `https://api.github.com/user/memberships/orgs/${encodeURIComponent(org)}`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'cicd-workflow-product',
          },
        },
      );

      if (response.status === 404) {
        this.logger.log(
          `Org membership check: "${org}" returned 404 (confirmed non-member or unaccepted invite).`,
        );
        return 'not_member';
      }

      if (!response.ok) {
        this.logger.warn(
          `Org membership check for "${org}" returned ${String(response.status)}; could not verify, denying access. ` +
            'Common causes: the OAuth token is missing the read:org scope, or the GitHub org has "OAuth App access restrictions" enabled and has not approved this app.',
        );
        return 'verification_failed';
      }

      const payload = (await response.json()) as { state?: string };
      if (payload.state === 'active') {
        return 'member';
      }
      if (payload.state === 'pending') {
        this.logger.log(
          `Org membership check: "${org}" invitation is pending acceptance.`,
        );
        return 'invitation_pending';
      }
      this.logger.log(
        `Org membership check: "${org}" returned state "${payload.state ?? 'unknown'}"; treating as non-member.`,
      );
      return 'not_member';
    } catch (err) {
      this.logger.warn(
        `Org membership check for "${org}" failed: ${err instanceof Error ? err.message : String(err)}; could not verify, denying access.`,
      );
      return 'verification_failed';
    }
  }

  private buildGitHubAuthorizationUrl(state: string): string {
    const authorizationUrl = new URL(
      'https://github.com/login/oauth/authorize',
    );
    authorizationUrl.searchParams.set('client_id', this.config.github.clientId);
    authorizationUrl.searchParams.set(
      'redirect_uri',
      this.config.github.callbackUrl,
    );
    authorizationUrl.searchParams.set('scope', this.config.github.scope);
    authorizationUrl.searchParams.set('state', state);

    return authorizationUrl.toString();
  }

  private async exchangeCodeForGitHubToken(code: string): Promise<string> {
    const response = await fetch(
      'https://github.com/login/oauth/access_token',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: new URLSearchParams({
          client_id: this.config.github.clientId,
          client_secret: this.config.github.clientSecret,
          code,
          redirect_uri: this.config.github.callbackUrl,
        }).toString(),
      },
    );

    if (!response.ok) {
      throw new Error('Failed to exchange OAuth code');
    }

    const payload = (await response.json()) as GitHubTokenResponse;
    if (!payload.access_token || payload.error) {
      throw new Error('GitHub did not return an access token');
    }

    return payload.access_token;
  }

  private async fetchGitHubUser(
    accessToken: string,
  ): Promise<GitHubNormalizedUser> {
    const response = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'cicd-workflow-product',
      },
    });

    if (!response.ok) {
      throw new Error('Failed to fetch GitHub profile');
    }

    const payload = (await response.json()) as GitHubUserResponse;

    let email = payload.email;
    if (!email) {
      email = await this.fetchPrimaryEmail(accessToken);
    }

    return {
      githubUserId: String(payload.id),
      login: payload.login,
      name: payload.name ?? payload.login,
      ...(payload.avatar_url !== undefined && {
        avatarUrl: payload.avatar_url,
      }),
      ...(email !== undefined && { email }),
    };
  }

  private async fetchPrimaryEmail(
    accessToken: string,
  ): Promise<string | undefined> {
    const response = await fetch('https://api.github.com/user/emails', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'cicd-workflow-product',
      },
    });

    if (!response.ok) {
      return undefined;
    }

    const payload = (await response.json()) as GitHubEmail[];
    const primary =
      payload.find((item) => item.primary && item.verified) ??
      payload.find((item) => item.verified);

    return primary?.email;
  }

  private withQuery(url: string, key: string, value: string): string {
    for (const candidate of [url, this.config.frontendUrl]) {
      if (!URL.canParse(candidate)) continue;
      const parsed = new URL(candidate);
      parsed.searchParams.set(key, value);
      return parsed.toString();
    }

    this.logger.error(
      `withQuery: could not build a valid URL from FRONTEND_URL ("${this.config.frontendUrl}"). Check the FRONTEND_URL env var in this environment.`,
    );
    return `/?${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
  }

  private normalizeReturnTo(returnTo?: string): string {
    if (!returnTo) {
      return this.config.frontendUrl;
    }

    if (returnTo.startsWith('/')) {
      return `${this.config.frontendUrl}${returnTo}`;
    }

    try {
      const parsed = new URL(returnTo);

      if (this.isAllowedReturnToOrigin(parsed.origin)) {
        return parsed.toString();
      }
    } catch {
      return this.config.frontendUrl;
    }

    return this.config.frontendUrl;
  }

  private isAllowedReturnToOrigin(origin: string): boolean {
    if (this.returnToOrigins.has(origin)) {
      return true;
    }

    if (origin.startsWith('https://')) {
      return this.returnToOriginPatterns.some((re) => re.test(origin));
    }

    return false;
  }

  private buildReturnToOrigins(
    frontendUrl: string,
    allowedOrigins?: string,
  ): Set<string> {
    const origins = new Set<string>();
    this.addReturnToOrigin(origins, frontendUrl);

    for (const origin of (allowedOrigins ?? '').split(',')) {
      this.addReturnToOrigin(origins, origin);
    }

    return origins;
  }

  private buildReturnToOriginPatterns(allowedPatterns?: string): RegExp[] {
    return (allowedPatterns ?? '')
      .split(',')
      .map((pattern) => pattern.trim())
      .filter((pattern) => pattern.length > 0)
      .flatMap((pattern) => {
        try {
          return [new RegExp(`^${pattern}$`)];
        } catch {
          return [];
        }
      });
  }

  private addReturnToOrigin(origins: Set<string>, value: string): void {
    const trimmed = value.trim();
    if (!trimmed) {
      return;
    }

    if (URL.canParse(trimmed)) origins.add(new URL(trimmed).origin);
  }

  private async establishSession(
    request: Request,
    user: SessionUser,
  ): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      request.session.regenerate((error) => {
        if (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
          return;
        }

        request.session.userId = user.id;
        request.session.user = user;
        delete request.session.oauthState;
        delete request.session.oauthReturnTo;
        delete request.session.oauthProvider;
        delete request.session.pendingArchived;
        resolve();
      });
    });
  }

  private hasGitHubCredentials(): boolean {
    return Boolean(
      this.config.github.clientId && this.config.github.clientSecret,
    );
  }

  private assertDevQuickLoginEnabled(): void {
    if (
      this.configService.get<string>('NODE_ENV') !== 'development' ||
      this.config.auth.devQuickLoginEnabled !== true
    ) {
      throw new NotFoundException();
    }
  }
}
