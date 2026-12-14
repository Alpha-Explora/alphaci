import type { GithubHttp } from './github-http';
import type { GithubOrganizationMember } from '#kernel/ports/github.port';
import type { Logger } from '@nestjs/common';
import type { GithubAppTokens } from './github-app-tokens';
import type { GithubAppSettings } from './github-app-tokens';

/**
 * The enforced organization's members and teams.
 */
export class GithubOrganizationClient {
  constructor(
    private readonly http: GithubHttp,
    private readonly logger: Logger,
    private readonly tokens: GithubAppTokens,
    private readonly settings: () => GithubAppSettings,
  ) {}

  /**
   * Every member of `org`, read with the first credential GitHub accepts.
   *
   * The caller's own OAuth token comes first because it is the one credential
   * every deployment has: login requests read:org, and a workspace lead is an
   * org member. An App installation needs a recorded install, which a fresh or
   * rebuilt database does not have, and relying on it alone left the member
   * picker empty for every user. The installations remain as fallbacks for
   * callers whose session carries no token.
   *
   * Null when nothing could read the roster. A refused credential hands over
   * to the next; only a roster that was actually read is returned.
   */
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

  /** Null when GitHub refuses the token for this roster, on any page. */
  private async fetchOrganizationMembers(
    org: string,
    token: string,
  ): Promise<GithubOrganizationMember[] | null> {
    const members: GithubOrganizationMember[] = [];
    const maxPages = 5; // caps the roster at 500 members per request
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

  /**
   * Whether `login` is an active member of `teamSlug` in the enforced org.
   *
   * Uses GET /orgs/{org}/teams/{team_slug}/memberships/{username}, which needs
   * either an App installation token with org `Members: Read` or a user token
   * carrying `read:org` (already in GITHUB_SCOPE).
   *
   *   200 + state 'active'  → true   (a 'pending' invite is NOT membership)
   *   404                   → false  (not a member, or team does not exist)
   *   anything else         → null   ("unknown" — the caller must NOT treat
   *                                   this as "not a member", or a transient
   *                                   403/5xx would silently demote people)
   *
   * The null-vs-false distinction is the whole safety story for role sync.
   */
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

  /**
   * Every active member login of `teamSlug` in the enforced org, using the
   * acting user's installation token. Returns [] when no token is available or
   * the read fails, the graceful-degradation
   * contract — callers reconciling roles must treat [] as "could not read"
   * rather than "the team is empty".
   */
  async listTeamMembers(userId: string, teamSlug: string): Promise<string[]> {
    const token = await this.tokens.getInstallationAccessTokenForUser(userId);
    if (!token) return [];
    return this.listTeamMembersWithToken(teamSlug, token);
  }

  /**
   * Roster variant for callers that already hold a token — notably background
   * jobs, which have no acting user to resolve an installation token from.
   */
  async listTeamMembersWithToken(
    teamSlug: string,
    token: string,
  ): Promise<string[]> {
    return (await this.readTeamRoster(teamSlug, token)) ?? [];
  }

  /**
   * The roster of `teamSlug`, or `null` when it could not be read: no org or
   * token, or any page refused (a 403 rate limit, a 404 for a team that does
   * not exist). A partial roster is never returned, because it would read as
   * "these people left the team". A team with no members is `[]`.
   */
  async readTeamRoster(
    teamSlug: string,
    token: string,
  ): Promise<string[] | null> {
    const org = this.settings().enforcedOrg;
    if (!teamSlug) return [];
    if (!org || !token) return null;

    const logins: string[] = [];
    const maxPages = 5; // cap at 500 members, same bound as the org roster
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
