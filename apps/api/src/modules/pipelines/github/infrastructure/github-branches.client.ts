import { BadGatewayException } from '@nestjs/common';
import type {
  GitHubBranchComparison,
  GitHubBranchRelation,
  GitHubCommitAuthor,
  GithubBranchProtectionSummary,
} from '#kernel/ports/github.port';
import type {
  GitHubBranchSummary,
  GitHubContentListing,
} from './github-workspace.types';
import {
  type GitHubCompareRow,
  type GitHubContentsRow,
  encodeRef,
  mapContentEntries,
  toBranchComparison,
  toFileListing,
} from './github-workspace.mapping';
import type { GithubHttp } from './github-http';

const LIST_BRANCHES_PAGE_SIZE = 100;
const LIST_BRANCHES_MAX_PAGES = 30;

interface GitHubContentResponse {
  content?: string;
  encoding?: string;
  sha?: string;
}

interface GitHubContentsWriteResponse {
  content?: { html_url?: string };
  commit?: { sha?: string; html_url?: string };
}

export class GithubBranchesClient {
  constructor(private readonly http: GithubHttp) {}

  async branchExists(
    accessToken: string,
    owner: string,
    repo: string,
    branch: string,
  ): Promise<boolean> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}`,
      { headers: this.http.workspaceHeaders(accessToken) },
    );
    return response.ok;
  }

  async requiresPullRequestToPush(
    accessToken: string,
    owner: string,
    repo: string,
    branch: string,
  ): Promise<boolean | null> {
    try {
      const response = await this.http.fetchWithRetry(
        `https://api.github.com/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}/protection`,
        { headers: this.http.workspaceHeaders(accessToken) },
      );

      if (response.status === 404) return false;
      if (!response.ok) return null;

      const payload = (await response.json()) as {
        required_pull_request_reviews?: unknown;
      };
      return payload.required_pull_request_reviews != null;
    } catch {
      return null;
    }
  }

  async getBranchProtectionSummary(
    accessToken: string,
    owner: string,
    repo: string,
    branch: string,
  ): Promise<GithubBranchProtectionSummary | 'plan_required' | null> {
    try {
      const response = await this.http.fetchWithRetry(
        `https://api.github.com/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}/protection`,
        { headers: this.http.workspaceHeaders(accessToken) },
      );

      if (response.status === 404) {
        return {
          protected: false,
          pullRequestRequired: false,
          allowForcePushes: true,
          allowDeletions: true,
        };
      }
      if (response.status === 403) {
        const refusal = (await response.json()) as { message?: string };
        return refusal.message?.startsWith('Upgrade to GitHub')
          ? 'plan_required'
          : null;
      }
      if (!response.ok) return null;

      const payload = (await response.json()) as {
        required_pull_request_reviews?: unknown;
        allow_force_pushes?: { enabled?: boolean };
        allow_deletions?: { enabled?: boolean };
      };
      return {
        protected: true,
        pullRequestRequired: payload.required_pull_request_reviews != null,
        allowForcePushes: payload.allow_force_pushes?.enabled ?? false,
        allowDeletions: payload.allow_deletions?.enabled ?? false,
      };
    } catch {
      return null;
    }
  }

  async createBranch(
    accessToken: string,
    owner: string,
    repo: string,
    branchName: string,
    fromBranch: string,
  ): Promise<void> {
    let ref: { object: { sha: string } } | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      if (attempt > 0) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
      }
      const refRes = await this.http.fetchWithRetry(
        `https://api.github.com/repos/${owner}/${repo}/git/ref/heads/${fromBranch}`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'cicd-workflow-product',
          },
        },
      );
      if (refRes.ok) {
        ref = (await refRes.json()) as { object: { sha: string } };
        break;
      }
    }
    if (!ref) {
      throw new BadGatewayException(
        `Could not resolve '${fromBranch}' branch on GitHub after retries. ` +
          'The repository may not have initialised yet; please retry in a few seconds.',
      );
    }

    const createRes = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}/git/refs`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ref: `refs/heads/${branchName}`,
          sha: ref.object.sha,
        }),
      },
    );
    if (!createRes.ok) {
      const err = await createRes.text();
      throw new BadGatewayException(
        `Branch '${branchName}' creation failed (${String(createRes.status)}): ${err}`,
      );
    }
  }

  async getFileContent(
    accessToken: string,
    owner: string,
    repo: string,
    filePath: string,
    ref: string,
  ): Promise<string | null> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}?ref=${encodeURIComponent(ref)}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
        },
      },
    );

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      const body = await response.text();
      throw new BadGatewayException(
        `GitHub file read failed (${String(response.status)}): ${body}`,
      );
    }

    const payload = (await response.json()) as GitHubContentResponse;
    if (!payload.content || payload.encoding !== 'base64') {
      return null;
    }

    return Buffer.from(payload.content, 'base64').toString('utf8');
  }

  async listBranches(
    accessToken: string,
    repoFullName: string,
  ): Promise<GitHubBranchSummary[]> {
    const branches: GitHubBranchSummary[] = [];
    for (let page = 1; page <= LIST_BRANCHES_MAX_PAGES; page += 1) {
      const batch =
        (await this.http.workspaceGet<
          Array<{
            name: string;
            protected?: boolean;
            commit?: { sha?: string };
          }>
        >(
          `https://api.github.com/repos/${repoFullName}/branches?per_page=${String(LIST_BRANCHES_PAGE_SIZE)}&page=${String(page)}`,
          accessToken,
          'branch list',
        )) ?? [];
      for (const branch of batch) {
        branches.push({
          name: branch.name,
          protected: branch.protected === true,
          commitSha: branch.commit?.sha ?? '',
        });
      }
      if (batch.length < LIST_BRANCHES_PAGE_SIZE) break;
    }
    return branches;
  }

  async listBranchHeadAuthors(
    accessToken: string,
    repoFullName: string,
  ): Promise<Map<string, string | null>> {
    const [owner, name] = repoFullName.split('/');
    const response = await this.http.fetchWithRetry(
      'https://api.github.com/graphql',
      {
        method: 'POST',
        headers: {
          ...this.http.workspaceHeaders(accessToken),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query:
            'query($owner:String!,$name:String!){repository(owner:$owner,name:$name){refs(refPrefix:"refs/heads/",first:100){nodes{name target{... on Commit{author{user{login}}}}}}}}',
          variables: { owner, name },
        }),
      },
    );
    if (!response.ok) {
      throw new BadGatewayException(
        `GitHub branch authors failed (${String(response.status)})`,
      );
    }
    const payload = (await response.json()) as {
      data?: {
        repository?: {
          refs?: {
            nodes?: Array<{
              name: string;
              target?: { author?: { user?: { login?: string } | null } };
            }>;
          };
        };
      };
    };
    const nodes = payload.data?.repository?.refs?.nodes;
    if (!nodes) {
      throw new BadGatewayException('GitHub branch authors returned no refs');
    }
    return new Map(
      nodes.map((n) => [n.name, n.target?.author?.user?.login ?? null]),
    );
  }

  async listRepoContents(
    accessToken: string,
    repoFullName: string,
    path: string,
    ref: string,
  ): Promise<GitHubContentListing> {
    const cleanPath = path.replace(/^\/+|\/+$/g, '');
    const url =
      `https://api.github.com/repos/${repoFullName}/contents/${cleanPath}` +
      `?ref=${encodeURIComponent(ref)}`;

    const payload = await this.http.workspaceGet<unknown>(
      url,
      accessToken,
      'contents read',
    );

    if (payload === null) {
      return { path: cleanPath, ref, entries: [], file: null };
    }

    if (Array.isArray(payload)) {
      return {
        path: cleanPath,
        ref,
        entries: mapContentEntries(payload as GitHubContentsRow[]),
        file: null,
      };
    }

    return toFileListing(payload as GitHubContentsRow, cleanPath, ref);
  }

  async putFileContent(
    accessToken: string,
    owner: string,
    repo: string,
    filePath: string,
    content: string,
    branch: string,
    message: string,
  ): Promise<{ commitSha: string; commitUrl: string | null }> {
    const encodedContent = Buffer.from(content, 'utf8').toString('base64');
    let existingSha: string | undefined;

    const checkRes = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
        },
      },
    );

    if (checkRes.ok) {
      const existing = (await checkRes.json()) as GitHubContentResponse;
      existingSha = existing.sha;
    } else if (checkRes.status !== 404) {
      const body = await checkRes.text();
      throw new BadGatewayException(
        `GitHub file lookup failed (${String(checkRes.status)}): ${body}`,
      );
    }

    const body: Record<string, unknown> = {
      message,
      content: encodedContent,
      branch,
    };

    if (existingSha) {
      body.sha = existingSha;
    }

    const putRes = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      },
    );

    if (!putRes.ok) {
      const errorBody = await putRes.text();
      throw new BadGatewayException(
        `GitHub file write failed (${String(putRes.status)}): ${errorBody}`,
      );
    }

    const payload = (await putRes.json()) as GitHubContentsWriteResponse;
    return {
      commitSha: payload.commit?.sha ?? '',
      commitUrl: payload.commit?.html_url ?? payload.content?.html_url ?? null,
    };
  }

  async compareBranches(
    accessToken: string,
    repoFullName: string,
    base: string,
    head: string,
  ): Promise<GitHubBranchComparison | null> {
    const payload = await this.http.workspaceGet<GitHubCompareRow>(
      `https://api.github.com/repos/${repoFullName}/compare/${encodeRef(base)}...${encodeRef(head)}`,
      accessToken,
      'branch comparison',
    );

    return payload ? toBranchComparison(payload) : null;
  }

  async getBranchRelation(
    accessToken: string,
    repoFullName: string,
    base: string,
    head: string,
  ): Promise<GitHubBranchRelation | null> {
    const payload = await this.http.workspaceGet<GitHubCompareRow>(
      `https://api.github.com/repos/${repoFullName}/compare/${encodeRef(base)}...${encodeRef(head)}?per_page=1`,
      accessToken,
      'branch relation',
    );
    const status = payload?.status;
    return status === 'ahead' ||
      status === 'behind' ||
      status === 'diverged' ||
      status === 'identical'
      ? status
      : null;
  }

  async getCommitAuthor(
    accessToken: string,
    repoFullName: string,
    sha: string,
  ): Promise<GitHubCommitAuthor | null> {
    const payload = await this.http.workspaceGet<{
      author?: { login?: string } | null;
      parents?: unknown[];
    }>(
      `https://api.github.com/repos/${repoFullName}/commits/${encodeURIComponent(sha)}`,
      accessToken,
      'commit detail',
    );

    if (!payload) {
      return null;
    }

    return {
      login: payload.author?.login ?? null,
      isMergeCommit: (payload.parents?.length ?? 0) > 1,
    };
  }
}
