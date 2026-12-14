import type { Logger } from '@nestjs/common';
import {
  BadGatewayException,
  ForbiddenException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { GitHubTokenPermissions } from '#kernel/ports/github.port';
import type { GithubHttp } from './github-http';
import type { GithubInstallationsRepository } from './github-installations.repository';
import { createSign } from 'node:crypto';

/** What the token code reads from configuration, read again on each use. */
export interface GithubAppSettings {
  readonly appId: string;
  readonly appPrivateKey: string;
  readonly appSlug: string;
  /** Empty when no organization is configured. */
  readonly enforcedOrg: string;
}

/**
 * The GitHub App's own credentials: its JWT, installation access tokens, and
 * the installation that covers an organization or repository.
 */
export class GithubAppTokens {
  constructor(
    private readonly http: GithubHttp,
    private readonly logger: Logger,
    private readonly installations: GithubInstallationsRepository | null,
    private readonly settings: () => GithubAppSettings,
    private readonly linkInstallation: (
      userId: string,
      installationId: number,
    ) => Promise<unknown>,
  ) {}

  createAppJwt(nowSeconds = Math.floor(Date.now() / 1000)): string {
    const { appId, appPrivateKey } = this.settings();

    if (!appId || !appPrivateKey) {
      throw new UnprocessableEntityException(
        'GitHub App credentials are not configured. Set GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY.',
      );
    }

    const header = this.base64UrlJson({ alg: 'RS256', typ: 'JWT' });
    const payload = this.base64UrlJson({
      iat: nowSeconds - 60,
      exp: nowSeconds + 540,
      iss: appId,
    });
    const unsigned = `${header}.${payload}`;
    const signature = createSign('RSA-SHA256')
      .update(unsigned)
      .sign(appPrivateKey, 'base64url');

    return `${unsigned}.${signature}`;
  }

  async createInstallationAccessToken(
    installationId: number,
    scope?: { repositories: string[]; permissions: GitHubTokenPermissions },
  ): Promise<string> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/app/installations/${String(installationId)}/access_tokens`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.createAppJwt()}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
          ...(scope ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(scope ? { body: JSON.stringify(scope) } : {}),
      },
    );

    if (!response.ok) {
      const body = await response.text();
      throw new BadGatewayException(
        `GitHub installation token request failed (${String(response.status)}): ${body}`,
      );
    }

    const payload = (await response.json()) as { token?: string };
    if (!payload.token) {
      throw new BadGatewayException(
        'GitHub installation token response did not include a token',
      );
    }

    return payload.token;
  }

  async getInstallationAccessTokenForUser(
    userId: string,
  ): Promise<string | null> {
    if (!this.installations) return null;

    const installations = await this.installations.findByUserId(userId);
    const installation =
      installations.find((item) => item.repositorySelection === 'all') ??
      installations[0];

    if (!installation) return null;

    try {
      return await this.createInstallationAccessToken(
        installation.installationId,
      );
    } catch (error) {
      this.logger.warn(
        `Could not create installation token for user ${userId}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  async getInstallationAccessTokenForUserRepo(
    userId: string,
    repoFullName: string,
  ): Promise<string | null> {
    if (!this.installations) return null;

    const [owner] = repoFullName.split('/');
    if (!owner) return null;

    const installations = await this.installations.findByUserId(userId);
    if (installations.length === 0) return null;

    const linkedRepos = await this.installations.findReposByUserId(userId);
    const normalizedRepoFullName = repoFullName.toLowerCase();
    const normalizedOwner = owner.toLowerCase();

    const selectedRepoInstallationId = linkedRepos.find(
      (repo) => repo.repoFullName.toLowerCase() === normalizedRepoFullName,
    )?.installationId;

    const installation =
      (selectedRepoInstallationId
        ? installations.find(
            (item) => item.installationId === selectedRepoInstallationId,
          )
        : undefined) ??
      installations.find(
        (item) =>
          item.repositorySelection === 'all' &&
          item.accountLogin?.toLowerCase() === normalizedOwner,
      );

    if (!installation) return null;

    try {
      return await this.createInstallationAccessToken(
        installation.installationId,
      );
    } catch (error) {
      this.logger.warn(
        `Could not create installation token for ${repoFullName} and user ${userId}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  async getOrganizationInstallationToken(org: string): Promise<string | null> {
    if (!this.installations) return null;
    try {
      const installationId =
        await this.installations.findInstallationIdByAccountLogin(org);
      return installationId === null
        ? null
        : await this.createInstallationAccessToken(installationId);
    } catch (error) {
      this.logger.warn(
        `Could not mint an installation token for org ${org}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  async getOrganizationProvisioningContext(
    userId: string,
    installationId: number,
  ): Promise<{ accessToken: string; ownerLogin: string }> {
    if (!this.installations) {
      throw new ServiceUnavailableException(
        'GitHub App installation records cannot be read: the database layer is not initialized on this deployment.',
      );
    }

    let installation = await this.installations.findByUserIdAndInstallationId(
      userId,
      installationId,
    );

    if (!installation) {
      throw new ForbiddenException(
        'The selected GitHub App installation is not linked to this account.',
      );
    }

    if (!installation.accountType) {
      await this.linkInstallation(userId, installationId);
      installation = await this.installations.findByUserIdAndInstallationId(
        userId,
        installationId,
      );
    }

    if (installation?.accountType !== 'Organization') {
      throw new ForbiddenException(
        'The selected GitHub App installation does not belong to an organization.',
      );
    }
    if (installation.repositorySelection !== 'all') {
      throw new ForbiddenException(
        'Organization repository creation requires GitHub App access to all repositories.',
      );
    }
    if (!installation.accountLogin) {
      throw new ForbiddenException(
        'The selected GitHub App installation has no organization login.',
      );
    }

    return {
      accessToken: await this.createInstallationAccessToken(installationId),
      ownerLogin: installation.accountLogin,
    };
  }

  /** True when GitHub App credentials (App ID + private key) are configured. */
  private hasAppCredentials(): boolean {
    const { appId, appPrivateKey } = this.settings();
    return Boolean(appId && appPrivateKey);
  }

  /**
   * Resolve the GitHub App installation for an org directly via the App JWT
   * (GET /orgs/{org}/installation). Requires no per-user linkage — the App is
   * installed once on the org and every request resolves it centrally.
   */
  private async getInstallationForOrg(orgLogin: string): Promise<{
    id: number;
    accountLogin: string;
    targetType: string;
    repositorySelection: string;
  }> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/orgs/${encodeURIComponent(orgLogin)}/installation`,
      {
        headers: {
          Authorization: `Bearer ${this.createAppJwt()}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
        },
      },
    );

    if (response.status === 404) {
      const appSlug = this.settings().appSlug;
      throw new ForbiddenException(
        `The GitHub App is not installed on the ${orgLogin} organization. ` +
          (appSlug
            ? `Install it at https://github.com/apps/${appSlug}/installations/new, ` +
              `choose the ${orgLogin} organization, and grant access to all repositories, then try again.`
            : `Install it on ${orgLogin} with access to all repositories, then try again.`),
      );
    }

    if (!response.ok) {
      const body = await response.text();
      throw new BadGatewayException(
        `GitHub org installation lookup failed (${String(response.status)}): ${body}`,
      );
    }

    const payload = (await response.json()) as {
      id: number;
      account?: { login?: string };
      target_type?: string;
      repository_selection?: string;
    };

    return {
      id: payload.id,
      accountLogin: payload.account?.login ?? orgLogin,
      targetType: payload.target_type ?? '',
      repositorySelection: payload.repository_selection ?? '',
    };
  }

  /**
   * Resolve the org provisioning context for a fixed org login (used when the
   * deployment enforces a single destination org, e.g. Alpha-Explora).
   *
   * The GitHub App is installed once on the enforced org, so the installation
   * is always resolved app-to-org via the App JWT — no per-user linkage is
   * consulted. Every failure names its exact cause: missing server credentials,
   * App not installed on the org, or insufficient repository access.
   */
  async getOrganizationProvisioningContextByLogin(
    orgLogin: string,
  ): Promise<{ accessToken: string; ownerLogin: string }> {
    if (!this.hasAppCredentials()) {
      throw new ServiceUnavailableException(
        `Repository creation in the ${orgLogin} organization is not available: ` +
          'this deployment has no GitHub App credentials. Set GITHUB_APP_ID and ' +
          'GITHUB_APP_PRIVATE_KEY (or GITHUB_APP / GITHUB_PRIVATE_KEY) and restart the service.',
      );
    }

    const installation = await this.getInstallationForOrg(orgLogin);

    if (installation.targetType !== 'Organization') {
      throw new ForbiddenException(
        `The GitHub App installation for ${orgLogin} is not an organization installation.`,
      );
    }
    if (installation.repositorySelection !== 'all') {
      throw new ForbiddenException(
        `The GitHub App is installed on ${orgLogin} with "${installation.repositorySelection}" ` +
          'repository access, but creating repositories requires "All repositories". ' +
          `Update it on GitHub: ${orgLogin} organization Settings -> GitHub Apps -> ` +
          `${this.settings().appSlug || 'the app'} -> Configure -> Repository access -> All repositories.`,
      );
    }

    return {
      accessToken: await this.createInstallationAccessToken(installation.id),
      ownerLogin: installation.accountLogin,
    };
  }

  /**
   * An installation token for the App's installation on one repository, asked
   * of GitHub and narrowed to that repository and `permissions`. Stored
   * installation rows are not used: they can be empty, and a token minted from
   * them could not be narrowed. Null when the App is not installed there.
   */
  async getRepoInstallationAccessToken(
    repoFullName: string,
    permissions: GitHubTokenPermissions,
  ): Promise<string | null> {
    const [owner, repo] = repoFullName.split('/');
    if (!owner || !repo) return null;

    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}/installation`,
      {
        headers: {
          Authorization: `Bearer ${this.createAppJwt()}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
        },
      },
    );
    if (response.status === 404) return null;
    if (!response.ok) {
      const body = await response.text();
      throw new BadGatewayException(
        `GitHub repository installation lookup failed (${String(response.status)}): ${body.slice(0, 300)}`,
      );
    }

    const payload = (await response.json()) as { id?: unknown };
    if (typeof payload.id !== 'number') return null;
    return this.createInstallationAccessToken(payload.id, {
      repositories: [repo],
      permissions,
    });
  }

  /** The enforced org's installation token, for a repository it owns. */
  private async enforcedOrgInstallationToken(
    repoFullName: string,
  ): Promise<string | null> {
    const org = this.settings().enforcedOrg;
    if (!org || repoFullName.split('/')[0]?.toLowerCase() !== org.toLowerCase())
      return null;
    try {
      return (await this.getOrganizationProvisioningContextByLogin(org))
        .accessToken;
    } catch (error) {
      this.logger.warn(
        `Could not resolve the ${org} installation for ${repoFullName}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  async requireInstallationToken(
    userId: string,
    repoFullName: string,
    consequence: string,
  ): Promise<string> {
    // The client org's installation first: a repository AlphaCI created there
    // is covered by it whoever asks, while a person's own linked installations
    // are often none at all (the QA flow resolves the same way).
    const token =
      (await this.enforcedOrgInstallationToken(repoFullName)) ??
      (await this.getInstallationAccessTokenForUserRepo(userId, repoFullName));
    if (!token) {
      throw new BadGatewayException(
        'The GitHub app is not installed for ' +
          repoFullName +
          ', so ' +
          consequence +
          '.',
      );
    }
    return token;
  }

  private base64UrlJson(value: Record<string, unknown>): string {
    return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
  }
}
