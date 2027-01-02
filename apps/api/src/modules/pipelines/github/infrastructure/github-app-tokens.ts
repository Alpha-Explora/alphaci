import type { Logger } from '@nestjs/common';
import {
  BadGatewayException,
  ForbiddenException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { unavailable } from '#kernel/http/coded-errors';
import type { ApprovedGithubOrganizationsPort } from '#kernel/ports/approved-github-organizations.port';
import type {
  GithubOrganizationInstallation,
  GitHubTokenPermissions,
} from '#kernel/ports/github.port';
import type { GithubHttp } from './github-http';
import type { GithubInstallationsRepository } from './github-installations.repository';
import { createSign } from 'node:crypto';

export interface GithubAppSettings {
  readonly appId: string;
  readonly appPrivateKey: string;
  readonly appSlug: string;
  readonly enforcedOrg: string;
}

interface OrganizationInstallationPayload {
  id: number;
  account?: { id?: number; login?: string };
  target_type?: string;
  repository_selection?: string;
  suspended_at?: string | null;
}

export class GithubAppTokens {
  constructor(
    private readonly http: GithubHttp,
    private readonly logger: Logger,
    private readonly installations: GithubInstallationsRepository,
    private readonly settings: () => GithubAppSettings,
    private readonly linkInstallation: (
      userId: string,
      installationId: number,
    ) => Promise<unknown>,
    private readonly approvedOrganizations: ApprovedGithubOrganizationsPort,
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

  private hasAppCredentials(): boolean {
    const { appId, appPrivateKey } = this.settings();
    return Boolean(appId && appPrivateKey);
  }

  private async fetchOrganizationInstallation(
    orgLogin: string,
  ): Promise<OrganizationInstallationPayload | null> {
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

    if (response.status === 404) return null;
    if (!response.ok) {
      const body = await response.text();
      throw new BadGatewayException(
        `GitHub org installation lookup failed (${String(response.status)}): ${body}`,
      );
    }
    return (await response.json()) as OrganizationInstallationPayload;
  }

  async readOrganizationInstallation(
    orgLogin: string,
  ): Promise<GithubOrganizationInstallation | null> {
    if (!this.hasAppCredentials()) {
      throw unavailable(
        'GITHUB_APP_NOT_CONFIGURED',
        'This deployment has no GitHub App credentials. Set GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY and restart the service.',
      );
    }
    const payload = await this.fetchOrganizationInstallation(orgLogin);
    if (!payload) return null;
    if (!payload.account?.id || !payload.account.login) {
      throw unavailable(
        'GITHUB_ORGANIZATION_UNREADABLE',
        `GitHub did not say which organization the installation on ${orgLogin} belongs to.`,
      );
    }
    return {
      installationId: payload.id,
      organizationId: payload.account.id,
      login: payload.account.login,
      allRepositories: payload.repository_selection === 'all',
      suspended: Boolean(payload.suspended_at),
    };
  }

  private async getInstallationForOrg(orgLogin: string): Promise<{
    id: number;
    accountLogin: string;
    targetType: string;
    repositorySelection: string;
  }> {
    const payload = await this.fetchOrganizationInstallation(orgLogin);
    if (!payload) {
      const appSlug = this.settings().appSlug;
      throw new ForbiddenException(
        `The GitHub App is not installed on the ${orgLogin} organization. ` +
          (appSlug
            ? `Install it at https://github.com/apps/${appSlug}/installations/new, ` +
              `choose the ${orgLogin} organization, and grant access to all repositories, then try again.`
            : `Install it on ${orgLogin} with access to all repositories, then try again.`),
      );
    }

    return {
      id: payload.id,
      accountLogin: payload.account?.login ?? orgLogin,
      targetType: payload.target_type ?? '',
      repositorySelection: payload.repository_selection ?? '',
    };
  }

  async getOrganizationProvisioningContextByLogin(
    orgLogin: string,
  ): Promise<{ accessToken: string; ownerLogin: string }> {
    if (!this.hasAppCredentials()) {
      throw new ServiceUnavailableException(
        `Repository creation in the ${orgLogin} organization is not available: ` +
          'this deployment has no GitHub App credentials. Set GITHUB_APP_ID and ' +
          'GITHUB_APP_PRIVATE_KEY and restart the service.',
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

  async getApprovedOrganizationToken(
    repoFullName: string,
  ): Promise<string | null> {
    const owner = repoFullName.split('/')[0];
    if (!owner) return null;
    const main = this.settings().enforcedOrg;
    try {
      return main && owner.toLowerCase() === main.toLowerCase()
        ? (await this.getOrganizationProvisioningContextByLogin(main))
            .accessToken
        : await this.otherApprovedOrganizationToken(owner);
    } catch (error) {
      this.logger.warn(
        `Could not resolve the ${owner} installation for ${repoFullName}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  private async otherApprovedOrganizationToken(
    owner: string,
  ): Promise<string | null> {
    const approvedId = await this.approvedOrganizations.findApprovedId(owner);
    if (!approvedId) return null;
    const installation = await this.readOrganizationInstallation(owner);
    if (
      !installation?.allRepositories ||
      String(installation.organizationId) !== approvedId
    ) {
      this.logger.warn(
        `${owner} is approved, but its GitHub App access is missing, limited or belongs to another organization.`,
      );
      return null;
    }
    return this.createInstallationAccessToken(installation.installationId);
  }

  async requireInstallationToken(
    userId: string,
    repoFullName: string,
    consequence: string,
  ): Promise<string> {
    const token =
      (await this.getApprovedOrganizationToken(repoFullName)) ??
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
