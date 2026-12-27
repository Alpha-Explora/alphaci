import type { Logger } from '@nestjs/common';
import {
  BadGatewayException,
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  conflict,
  forbidden,
  notFound,
  unavailable,
} from '#kernel/http/coded-errors';
import type { CreateRepoDto } from '../api/dto/create-repo.dto';
import {
  type GitHubInstallationRepositories,
  type GitHubRepo,
  type GitHubRepoPermissionsResult,
  type GitHubRepositoryRef,
  type GitHubRepositoryState,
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

interface InstallationRepositoryResponse {
  id: number;
  full_name: string;
  name: string;
  private: boolean;
  archived: boolean;
  size: number;
  language: string | null;
  default_branch: string;
  html_url: string;
  pushed_at: string | null;
}

const REPOSITORIES_PER_PAGE = 100;
const MAX_REPOSITORY_PAGES = 5;
const READ_PERMISSIONS: ReadonlySet<string> = new Set([
  'read',
  'write',
  'admin',
]);

export class GithubRepositoriesClient {
  constructor(
    private readonly http: GithubHttp,
    private readonly logger: Logger,
    private readonly settings: () => GithubAppSettings,
  ) {}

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
    if (response.status === 404) return false;

    const body = await response.text();
    throw new BadGatewayException(
      `GitHub repo existence check failed (${String(response.status)}): ${body}`,
    );
  }

  async listInstallationRepositories(
    accessToken: string,
  ): Promise<GitHubInstallationRepositories> {
    const found: InstallationRepositoryResponse[] = [];
    let total = 0;
    for (let page = 1; page <= MAX_REPOSITORY_PAGES; page += 1) {
      const payload = await this.http.workspaceGet<{
        total_count: number;
        repositories: InstallationRepositoryResponse[];
      }>(
        `https://api.github.com/installation/repositories?per_page=${String(REPOSITORIES_PER_PAGE)}&page=${String(page)}`,
        accessToken,
        'repository listing',
      );
      if (!payload) break;
      total = payload.total_count;
      found.push(...payload.repositories);
      if (payload.repositories.length < REPOSITORIES_PER_PAGE) break;
    }
    return {
      truncated: total > found.length,
      repositories: found
        .map((repository) => ({
          id: repository.id,
          fullName: repository.full_name,
          name: repository.name,
          private: repository.private,
          archived: repository.archived,
          empty: repository.size === 0,
          language: repository.language,
          defaultBranch: repository.default_branch,
          htmlUrl: repository.html_url,
          pushedAt: repository.pushed_at,
        }))
        .sort((a, b) => (b.pushedAt ?? '').localeCompare(a.pushedAt ?? '')),
    };
  }

  async getRepositoryState(
    accessToken: string,
    repository: GitHubRepositoryRef,
  ): Promise<GitHubRepositoryState | null> {
    const path =
      'id' in repository
        ? `repositories/${repository.id}`
        : `repos/${repository.fullName}`;
    const found = await this.http.workspaceGet<{
      id: number;
      full_name: string;
      archived: boolean;
    }>(`https://api.github.com/${path}`, accessToken, 'repository lookup');
    return (
      found && {
        id: found.id,
        fullName: found.full_name,
        archived: found.archived,
      }
    );
  }

  async updateRepository(
    accessToken: string,
    repoFullName: string,
    change: { name: string } | { archived: boolean },
  ): Promise<GitHubRepositoryState> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${repoFullName}`,
      {
        method: 'PATCH',
        headers: {
          ...this.http.workspaceHeaders(accessToken),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(change),
      },
    );
    if (response.status === 404) {
      throw notFound(
        'GITHUB_REPOSITORY_NOT_FOUND',
        `GitHub could not find ${repoFullName}.`,
      );
    }
    if (response.status === 403) {
      throw forbidden(
        'GITHUB_CHANGE_REFUSED',
        `GitHub refused the change to ${repoFullName}. The AlphaCI GitHub App needs Administration: write.`,
      );
    }
    if (response.status === 422) {
      throw conflict(
        'REPOSITORY_NAME_TAKEN',
        'GitHub does not accept this name. Another repository may already use it.',
      );
    }
    if (!response.ok) {
      throw unavailable(
        'GITHUB_UPDATE_FAILED',
        `GitHub did not save the change (${String(response.status)}). Try again in a moment.`,
      );
    }
    const updated = (await response.json()) as {
      id: number;
      full_name: string;
      archived: boolean;
    };
    return {
      id: updated.id,
      fullName: updated.full_name,
      archived: updated.archived,
    };
  }

  async canUserReadRepo(
    accessToken: string,
    repoFullName: string,
    login: string,
  ): Promise<boolean> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${repoFullName}/collaborators/${encodeURIComponent(login)}/permission`,
      { headers: this.http.workspaceHeaders(accessToken) },
    );
    if (response.status === 404) return false;
    if (!response.ok) {
      throw new BadGatewayException({
        statusCode: 502,
        error: 'Bad Gateway',
        code: 'GITHUB_ACCESS_UNCONFIRMED',
        message: `GitHub could not confirm access to ${repoFullName} (${String(response.status)}).`,
      });
    }
    const payload = (await response.json()) as { permission?: string };
    return READ_PERMISSIONS.has(payload.permission ?? '');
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
