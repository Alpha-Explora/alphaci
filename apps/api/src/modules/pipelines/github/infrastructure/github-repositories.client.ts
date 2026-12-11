import type { Logger } from '@nestjs/common';
import {
  BadGatewayException,
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { CreateRepoDto } from '../api/dto/create-repo.dto';
import {
  type GitHubRepo,
  type GitHubRepoPermissionsResult,
  GithubRepoDeleteError,
} from '#kernel/ports/github.port';
import type { GithubHttp } from './github-http';
import type { GithubAppSettings } from './github-app-tokens';

interface GitHubRepoResponse {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  description: string | null;
  default_branch: string;
  html_url: string;
  updated_at: string;
}

/**
 * Repositories: listing, reading, creating them in the enforced organization,
 * deleting them, and what the caller may do on one.
 */
export class GithubRepositoriesClient {
  constructor(
    private readonly http: GithubHttp,
    private readonly logger: Logger,
    private readonly settings: () => GithubAppSettings,
  ) {}

  /**
   * Returns true if the repository exists and the token has access to it.
   * Returns false only on 404 (deleted or never existed).
   * Throws on 401/403 and other unexpected statuses (5xx, network errors) —
   * those don't confirm the repo is gone, they mean the check itself is
   * unreliable (bad/revoked token, secondary rate limit, transient outage).
   * Callers must not treat a thrown error as "not found".
   */
  async repoExists(
    accessToken: string,
    repoFullName: string,
  ): Promise<boolean> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${repoFullName}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
        },
      },
    );

    if (response.status === 200) return true;
    // 404 alone confirms GitHub does not have this repo. 401/403 are
    // ambiguous — they can mean the token was revoked, the repo's visibility
    // changed, or GitHub's secondary rate limit kicked in — none of which
    // mean the repo is actually gone. Treating them as "not found" would
    // mass-orphan every project checked with the same bad token in one sync
    // pass, so they fall through to the throw below instead, which callers
    // (syncProjects) already treat as a skippable, non-conclusive check.
    if (response.status === 404) return false;

    const body = await response.text();
    throw new BadGatewayException(
      `GitHub repo existence check failed (${String(response.status)}): ${body}`,
    );
  }

  async listRepos(accessToken: string): Promise<GitHubRepo[]> {
    const response = await this.http.fetchWithRetry(
      'https://api.github.com/user/repos?per_page=100&sort=updated&type=all',
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
        },
      },
    );

    if (!response.ok) {
      return [];
    }

    const payload = (await response.json()) as GitHubRepoResponse[];
    return payload.map((repo) => this.toRepo(repo));
  }

  async getRepo(
    accessToken: string,
    owner: string,
    repo: string,
  ): Promise<GitHubRepo> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
        },
      },
    );

    if (!response.ok) {
      const body = await response.text();
      throw new BadGatewayException(
        `GitHub repo lookup failed (${String(response.status)}): ${body}`,
      );
    }

    const payload = (await response.json()) as GitHubRepoResponse;
    return this.toRepo(payload);
  }

  private toRepo(repo: GitHubRepoResponse): GitHubRepo {
    return {
      id: repo.id,
      name: repo.name,
      fullName: repo.full_name,
      private: repo.private,
      description: repo.description,
      defaultBranch: repo.default_branch,
      htmlUrl: repo.html_url,
      updatedAt: repo.updated_at,
    };
  }

  async createRepo(
    accessToken: string,
    dto: CreateRepoDto,
    ownerLogin?: string,
  ): Promise<{
    repoUrl: string;
    cloneUrl: string;
    ownerLogin: string;
    repoName: string;
  }> {
    // Repositories are ALWAYS created inside a GitHub organization. The personal
    // `POST /user/repos` path has been removed entirely so a repository can never
    // be provisioned into a user's own account — not through a missing owner, and
    // not through configuration. `getEnforcedOrg()` is empty when no
    // GITHUB_ENFORCED_ORG is set, and the guard below is how that surfaces.
    const targetOwner = ownerLogin || this.settings().enforcedOrg;
    if (!targetOwner) {
      throw new ForbiddenException(
        'Repository creation is locked to a GitHub organization, but no ' +
          'destination org is configured. Set GITHUB_ENFORCED_ORG to a valid ' +
          'organization login.',
      );
    }

    return this.createRepoForOrg(accessToken, dto, targetOwner);
  }

  private async createRepoForOrg(
    accessToken: string,
    dto: CreateRepoDto,
    orgLogin: string,
  ): Promise<{
    repoUrl: string;
    cloneUrl: string;
    ownerLogin: string;
    repoName: string;
  }> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/orgs/${orgLogin}/repos`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: dto.repoName,
          description: dto.description ?? '',
          private: dto.private,
          auto_init: true,
          default_branch: 'main',
        }),
      },
    );

    if (!response.ok) {
      const body = await response.text();
      if (response.status === 401 || response.status === 403) {
        // GitHub says exactly why here — "OAuth App access restrictions",
        // "Resource not accessible by integration", "must be a member" — and
        // dropping it left only generic advice that sent people to check
        // things that were already correct. The 422 and 5xx branches below
        // always included the body; this one is why a 403 took an
        // investigation to read.
        throw new ForbiddenException(
          `GitHub denied repository creation in organization ${orgLogin} (${String(response.status)}): ${body}`,
        );
      }
      if (response.status === 404) {
        throw new ForbiddenException(
          `GitHub organization ${orgLogin} is unavailable to the signed-in user or OAuth token. Sign out and sign back in with GitHub, then confirm the user belongs to the organization.`,
        );
      }
      if (response.status === 422) {
        throw new UnprocessableEntityException(
          `Repository already exists in ${orgLogin} or the name is invalid: ${body}`,
        );
      }
      throw new BadGatewayException(
        `GitHub repo creation failed (${String(response.status)}): ${body}`,
      );
    }

    const repo = (await response.json()) as {
      html_url: string;
      clone_url: string;
      owner: { login: string };
      name: string;
    };

    return {
      repoUrl: repo.html_url,
      cloneUrl: repo.clone_url,
      ownerLogin: repo.owner.login,
      repoName: repo.name,
    };
  }

  /**
   * Best-effort repository deletion, used to compensate a provisioning failure
   * so a half-created repo is not left orphaned (which would 422 on retry).
   * Never throws: deletion requires the `delete_repo` OAuth scope, which may be
   * absent — failures are logged and swallowed so they cannot mask the original
   * provisioning error. Returns true only when GitHub confirmed the deletion.
   */
  async deleteRepo(
    accessToken: string,
    owner: string,
    repo: string,
  ): Promise<boolean> {
    try {
      const response = await this.http.fetchWithRetry(
        `https://api.github.com/repos/${owner}/${repo}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'cicd-workflow-product',
          },
        },
      );

      if (response.status === 204) {
        return true;
      }

      this.logger.warn(
        `Compensating repo delete for ${owner}/${repo} returned ${String(response.status)}; manual cleanup may be required`,
      );
      return false;
    } catch (error) {
      this.logger.warn(
        `Compensating repo delete for ${owner}/${repo} failed: ${(error as Error).message}`,
      );
      return false;
    }
  }

  /**
   * User-initiated repository deletion (project delete's opt-in "also delete
   * the GitHub repo" path). Unlike deleteRepo() above — a silent best-effort
   * compensating action that other call sites depend on staying silent —
   * this throws a typed GithubRepoDeleteError on any non-success response so
   * the caller can show the user *why* it failed, most importantly
   * distinguishing a missing `delete_repo` OAuth scope (session token was
   * issued before that scope was added; user must reconnect GitHub) from a
   * repo that's already gone or some other API error.
   */
  async deleteRepoForUser(
    accessToken: string,
    owner: string,
    repo: string,
  ): Promise<void> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
        },
      },
    );

    if (response.status === 204) {
      return;
    }

    if (response.status === 404) {
      throw new GithubRepoDeleteError(
        'not_found',
        `GitHub could not find ${owner}/${repo}. If it is already deleted, untick "also delete on GitHub" to disconnect the project on its own.`,
      );
    }

    if (response.status === 401) {
      throw new GithubRepoDeleteError(
        'token_rejected',
        `GitHub rejected this session's token, so ${owner}/${repo} was not deleted. Sign out and sign back in, then try again.`,
      );
    }

    if (response.status === 403) {
      throw await this.explainRepoDeleteRefusal(response, owner, repo);
    }

    const body = await response.text().catch(() => '');
    const summary = body ? ` ${body.slice(0, 300)}` : '';
    throw new GithubRepoDeleteError(
      'other',
      `GitHub repo deletion failed (${String(response.status)}):${summary}`,
    );
  }

  /**
   * Why GitHub answered 403 to a repository delete, as far as it said.
   *
   * This used to be one canned sentence blaming a missing `delete_repo` scope.
   * Two real deletions got it while the login requested that scope and the
   * user was an organisation admin, so the advice - reconnect your account -
   * could not have helped. The response carries better evidence, and it is
   * read in order of how directly it answers:
   *
   *   1. GitHub's own words. An organisation with OAuth app access
   *      restrictions names them in the body. It is matched, never echoed:
   *      the message that reaches the user is still written here.
   *   2. The token's granted scopes. GitHub returns X-OAuth-Scopes for OAuth
   *      tokens, so a missing `delete_repo` is a fact, not an inference.
   *   3. Neither. Then the cause is not established, and the message lists
   *      what it usually is instead of choosing one.
   */
  private async explainRepoDeleteRefusal(
    response: Response,
    owner: string,
    repo: string,
  ): Promise<GithubRepoDeleteError> {
    const body = await response.text().catch(() => '');
    if (/OAuth App access restrictions/i.test(body)) {
      return new GithubRepoDeleteError(
        'org_restricted',
        `The ${owner} organization restricts which apps can act on its repositories, and ALPHACI is not approved, so ${owner}/${repo} was not deleted. An organization owner can approve it under Settings → Third-party application access policy.`,
      );
    }

    // Absent for GitHub App and fine-grained tokens, and in some test doubles,
    // so a missing header means "unknown", never "no delete_repo".
    const grantedScopes = response.headers?.get('x-oauth-scopes') ?? null;
    if (grantedScopes !== null) {
      const scopes = grantedScopes
        .split(',')
        .map((scope) => scope.trim())
        .filter(Boolean);
      if (!scopes.includes('delete_repo')) {
        return new GithubRepoDeleteError(
          'missing_scope',
          `This session's GitHub token does not include permission to delete repositories, so ${owner}/${repo} was not deleted. Sign out and sign back in to grant it.`,
        );
      }
    }

    const scopeNote =
      grantedScopes === null
        ? ''
        : ' even though the token can delete repositories';
    return new GithubRepoDeleteError(
      'forbidden',
      `GitHub refused to delete ${owner}/${repo}${scopeNote}. Deleting a repository needs admin rights on it, and the organization must allow its members to delete repositories.`,
    );
  }

  /**
   * What the caller may do on the repository, read with their own token. A
   * sign-in GitHub no longer accepts is `unauthorized`; any other answer that
   * does not show the repository is `unreadable`. Neither guesses at access.
   */
  async getRepoPermissions(
    accessToken: string,
    repoFullName: string,
  ): Promise<GitHubRepoPermissionsResult> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${repoFullName}`,
      { headers: this.http.workspaceHeaders(accessToken) },
    );
    if (response.status === 401) return { read: false, reason: 'unauthorized' };
    if (!response.ok) return { read: false, reason: 'unreadable' };
    const payload = (await response.json()) as {
      permissions?: { push?: boolean; admin?: boolean };
    };
    return {
      read: true,
      push: payload.permissions?.push === true,
      admin: payload.permissions?.admin === true,
    };
  }
}
