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

/** GitHub's largest page for the branch list. */
const LIST_BRANCHES_PAGE_SIZE = 100;
/** 3,000 branches. Past it the list is cut short, not an error. */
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

/**
 * One repository's branches and files: existence, protection, creation,
 * listings, contents, comparisons and commit authors.
 */
export class GithubBranchesClient {
  constructor(private readonly http: GithubHttp) {}

  /** True when `branch` exists on the repository. */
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

  /**
   * Whether direct pushes to a branch are blocked by protection rules.
   *
   * Onboarding commits the workflow files straight to the default branch, so a
   * rule requiring pull requests turns the whole attempt into a failure AFTER
   * secrets have been written. Knowing in advance lets the UI say so first.
   *
   * A token that cannot read protection returns `null` — "unknown", never
   * "unprotected". Reporting a guess as a fact is how a preflight becomes worse
   * than no preflight.
   */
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

      // 404 is the documented answer for "this branch has no protection".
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
  ): Promise<GithubBranchProtectionSummary | null> {
    try {
      const response = await this.http.fetchWithRetry(
        `https://api.github.com/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}/protection`,
        { headers: this.http.workspaceHeaders(accessToken) },
      );

      // 404 is GitHub's documented answer for "no protection on this branch",
      // where force pushes and deletions are allowed by default.
      if (response.status === 404) {
        return {
          protected: false,
          pullRequestRequired: false,
          allowForcePushes: true,
          allowDeletions: true,
        };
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

  // ─── Workspace reads ──────────────────────────────────────────────────────
  //
  // Everything below is READ-ONLY and exists to render a project's Code, Pull
  // requests and Pipeline runs tabs. They share one discipline, because they
  // run against an installation token whose rate limit is shared by the whole
  // organisation:
  //
  //   * the run LIST is the only thing a screen may poll;
  //   * a run's jobs load when someone opens that run, never inside the poll;
  //   * a job's log loads when someone opens that job, and is never polled.
  //
  // Breaking that ordering is how a handful of open tabs exhausts the org's
  // hourly budget and every other GitHub call in the product starts failing.

  /**
   * Every branch of the repository. GitHub lists them 100 at a time, sorted
   * by name, so a lookup that reads only the first page misses any branch
   * that sorts after the hundredth: `uat` and `main` are near the end of the
   * alphabet. A repository under 100 branches still costs one request.
   */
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

  /**
   * What a pull request from `head` into `base` would contain.
   *
   * One read answers the compose screen: ahead/behind, the commits, and the
   * per-file diffs. A missing ref is GitHub's 404, which comes back as null so
   * the caller can say which branch is gone instead of reporting a 502.
   */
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

  /**
   * Just the status of `compare/{base}...{head}`: `per_page=1` keeps the
   * payload to one commit, and the file list is never read. Used where only
   * "does A contain B" matters (Iteration delivery), not the diff itself.
   */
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

  /**
   * Who GitHub attributes a single commit to, for best-effort notification
   * attribution (never a full commit view — see GitHubCommitAuthor).
   *
   * `author.login` is only present when the commit is linked to a GitHub
   * account; an unlinked email (a bot, a squash-merge service account)
   * comes back as `author: null` from GitHub itself, which this passes
   * through as `login: null` rather than falling back to the free-text git
   * author name the way toComparisonCommit does for the branch-comparison
   * UI — attribution needs a real account to map to an ALPHACI user, and a
   * display name that cannot be mapped is not a fallback worth guessing at.
   */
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
