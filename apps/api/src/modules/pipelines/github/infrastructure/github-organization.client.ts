import type { GithubHttp } from './github-http';
import type { GithubOrganizationMember } from '#kernel/ports/github.port';
import type { Logger } from '@nestjs/common';
import type { GithubAppTokens } from './github-app-tokens';
import type { GithubAppSettings } from './github-app-tokens';

export class GithubOrganizationClient {
  constructor(
    private readonly http: GithubHttp,
    private readonly logger: Logger,
    private readonly tokens: GithubAppTokens,
    private readonly settings: () => GithubAppSettings,
  ) {}

  async readOrganizationMembers(input: {
    org: string;
    userId: string;
    userToken: string | null;
  }): Promise<GithubOrganizationMember[] | null> {
    const org = input.org.trim();
    if (!org) return null;

    const credentials: Array<{
      label: string;
      token: () => Promise<string | null>;
    }> = [
      { label: 'user token', token: () => Promise.resolve(input.userToken) },
      {
        label: "user's App installation",
        token: () =>
          this.tokens.getInstallationAccessTokenForUser(input.userId),
      },
      {
        label: "org's App installation",
        token: () => this.tokens.getOrganizationInstallationToken(org),
      },
    ];

    for (const credential of credentials) {
      const token = await credential.token();
      if (!token) continue;
      const members = await this.fetchOrganizationMembers(org, token);
      if (members) return members;
      this.logger.warn(
        `Organization ${org} roster unreadable with the ${credential.label}; trying the next credential.`,
      );
    }
    return null;
  }

  private async fetchOrganizationMembers(
    org: string,
    token: string,
  ): Promise<GithubOrganizationMember[] | null> {
    const members: GithubOrganizationMember[] = [];
    const maxPages = 5;
    for (let page = 1; page <= maxPages; page += 1) {
      const response = await this.http.fetchWithRetry(
        `https://api.github.com/orgs/${encodeURIComponent(org)}/members?per_page=100&page=${String(page)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'cicd-workflow-product',
          },
        },
      );
      if (!response.ok) {
        this.logger.warn(
          `Listing members of org ${org} returned ${String(response.status)}. A user token needs read:org and the org's approval of this OAuth app; an installation needs org Members:Read.`,
        );
        return null;
      }
      const batch = (await response.json()) as Array<{
        login: string;
        avatar_url?: string | null;
      }>;
      for (const item of batch) {
        members.push({ login: item.login, avatarUrl: item.avatar_url ?? null });
      }
      if (batch.length < 100) break;
    }
    return members;
  }

  async getTeamMembership(
    teamSlug: string,
    login: string,
    token: string,
  ): Promise<boolean | null> {
    const org = this.settings().enforcedOrg;
    if (!org || !teamSlug || !login) return null;

    try {
      const response = await this.http.fetchWithRetry(
        `https://api.github.com/orgs/${encodeURIComponent(org)}/teams/${encodeURIComponent(teamSlug)}/memberships/${encodeURIComponent(login)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'cicd-workflow-product',
          },
        },
      );

      if (response.status === 404) return false;
      if (!response.ok) {
        this.logger.warn(
          `Team membership check for ${login} in ${org}/${teamSlug} returned ${String(response.status)} — treating as unknown. Check the App has org Members:Read.`,
        );
        return null;
      }

      const payload = (await response.json()) as { state?: string };
      return payload.state === 'active';
    } catch (error) {
      this.logger.warn(
        `Team membership check for ${login} in ${org}/${teamSlug} failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  async listTeamMembers(userId: string, teamSlug: string): Promise<string[]> {
    const token = await this.tokens.getInstallationAccessTokenForUser(userId);
    if (!token) return [];
    return this.listTeamMembersWithToken(teamSlug, token);
  }

  async listTeamMembersWithToken(
    teamSlug: string,
    token: string,
  ): Promise<string[]> {
    return (await this.readTeamRoster(teamSlug, token)) ?? [];
  }

  async readTeamRoster(
    teamSlug: string,
    token: string,
  ): Promise<string[] | null> {
    const org = this.settings().enforcedOrg;
    if (!teamSlug) return [];
    if (!org || !token) return null;

    const logins: string[] = [];
    const maxPages = 5;
    for (let page = 1; page <= maxPages; page += 1) {
      const response = await this.http.fetchWithRetry(
        `https://api.github.com/orgs/${encodeURIComponent(org)}/teams/${encodeURIComponent(teamSlug)}/members?per_page=100&page=${String(page)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'cicd-workflow-product',
          },
        },
      );
      if (!response.ok) {
        this.logger.warn(
          `Could not list members of team ${org}/${teamSlug} (${String(response.status)}) — check the App has org Members:Read`,
        );
        return null;
      }
      const batch = (await response.json()) as Array<{ login: string }>;
      for (const item of batch) logins.push(item.login);
      if (batch.length < 100) break;
    }
    return logins;
  }
}
