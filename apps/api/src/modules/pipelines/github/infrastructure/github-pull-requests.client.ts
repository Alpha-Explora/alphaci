import {
  ACTIONS_APP_SLUG,
  type CheckWorkflowInfo,
  type GitHubAnnotationRow,
  type GitHubCheckRunRow,
  type GitHubCheckSuiteRunRow,
  type GitHubCommitStatusRow,
  type GitHubPullRequestFileRow,
  type GitHubPullRequestRow,
  MAX_ANNOTATED_CHECKS,
  indexWorkflowRunsByCheckSuite,
  isFailedCheck,
  toCheckRunCheck,
  toCodeAnnotations,
  toPullRequestDetail,
  toPullRequestFile,
  toPullRequestSummary,
  toStatusCheck,
  userWriteRefusal,
  validationMessage,
} from './github-workspace.mapping';
import type { Logger } from '@nestjs/common';
import { BadGatewayException } from '@nestjs/common';
import type {
  GitHubMergeResult,
  GitHubPullRequestCheck,
  GitHubPullRequestDetail,
  GitHubPullRequestFile,
  GitHubPullRequestSummary,
} from './github-workspace.types';
import type {
  GitHubOpenPullRequestInput,
  GitHubOpenPullRequestResult,
} from '#kernel/ports/github.port';
import type { GithubHttp } from './github-http';

interface GitHubPullRequestResponse {
  number?: number;
  html_url?: string;
}

/**
 * Pull requests: listing, reading with files and checks, opening and merging.
 */
export class GithubPullRequestsClient {
  constructor(
    private readonly http: GithubHttp,
    private readonly logger: Logger,
  ) {}

  async listPullRequests(
    accessToken: string,
    repoFullName: string,
    state: 'open' | 'closed' | 'all' = 'all',
    limit = 30,
  ): Promise<GitHubPullRequestSummary[]> {
    const params = new URLSearchParams({
      state,
      per_page: String(Math.min(limit, 50)),
      sort: 'updated',
      direction: 'desc',
    });

    const payload = await this.http.workspaceGet<GitHubPullRequestRow[]>(
      `https://api.github.com/repos/${repoFullName}/pulls?${params.toString()}`,
      accessToken,
      'pull request list',
    );

    return (payload ?? []).map((pr) => toPullRequestSummary(pr));
  }

  /**
   * The changed files and diffs for one pull request.
   *
   * GitHub omits `patch` for binary files and for very large diffs. That is
   * passed through as null rather than defaulted to an empty string, so the UI
   * can say "diff not shown" instead of rendering a changed file as unchanged.
   */
  async getPullRequestFiles(
    accessToken: string,
    repoFullName: string,
    pullNumber: number,
    limit = 100,
  ): Promise<GitHubPullRequestFile[]> {
    const payload = await this.http.workspaceGet<GitHubPullRequestFileRow[]>(
      `https://api.github.com/repos/${repoFullName}/pulls/${String(pullNumber)}/files?per_page=${String(Math.min(limit, 100))}`,
      accessToken,
      'pull request file list',
    );

    return (payload ?? []).map((file) => toPullRequestFile(file));
  }

  async createPullRequest(
    accessToken: string,
    owner: string,
    repo: string,
    pullRequest: { title: string; head: string; base: string; body?: string },
  ): Promise<{ number: number; htmlUrl: string }> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${owner}/${repo}/pulls`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(pullRequest),
      },
    );

    if (!response.ok) {
      const body = await response.text();
      throw new BadGatewayException(
        `GitHub pull request creation failed (${String(response.status)}): ${body}`,
      );
    }

    const payload = (await response.json()) as GitHubPullRequestResponse;
    if (!payload.number || !payload.html_url) {
      throw new BadGatewayException(
        'GitHub pull request response was incomplete',
      );
    }

    return { number: payload.number, htmlUrl: payload.html_url };
  }

  /**
   * One pull request in detail, including whether GitHub will let it merge.
   *
   * The list endpoint omits `mergeable_state`, and that is the field the
   * product needs: it is the difference between "cannot merge" and "cannot
   * merge because a review is required". GitHub computes it asynchronously and
   * answers `unknown` until it has, which is passed through rather than
   * guessed at.
   *
   * A missing pull request is null, not an error: a number typed into a URL is
   * a normal way to arrive at one that does not exist.
   */
  async getPullRequest(
    accessToken: string,
    repoFullName: string,
    pullNumber: number,
  ): Promise<GitHubPullRequestDetail | null> {
    const payload = await this.http.workspaceGet<GitHubPullRequestRow>(
      `https://api.github.com/repos/${repoFullName}/pulls/${String(pullNumber)}`,
      accessToken,
      'pull request detail',
    );

    return payload ? toPullRequestDetail(payload) : null;
  }

  /**
   * The checks GitHub ran against a pull request's head commit.
   *
   * Both APIs are read, because they report different things and a pipeline
   * can use either: check RUNS come from GitHub Actions and apps, while the
   * combined STATUS covers older integrations that post commit statuses. Asking
   * only for check runs would show a green pull request whose required status
   * context had failed.
   */
  async getPullRequestChecks(
    accessToken: string,
    repoFullName: string,
    headSha: string,
  ): Promise<GitHubPullRequestCheck[]> {
    const runs = await this.http.workspaceGet<{
      check_runs?: GitHubCheckRunRow[];
    }>(
      `https://api.github.com/repos/${repoFullName}/commits/${headSha}/check-runs?per_page=100`,
      accessToken,
      'pull request check runs',
    );

    const checkRunRows = runs?.check_runs ?? [];
    // The workflow lookup is only worth a call when an Actions check exists.
    const workflows = checkRunRows.some(
      (row) => row.app?.slug === ACTIONS_APP_SLUG,
    )
      ? await this.workflowsByCheckSuite(accessToken, repoFullName, headSha)
      : new Map<number, CheckWorkflowInfo>();

    const checks: GitHubPullRequestCheck[] = checkRunRows.map((row) =>
      toCheckRunCheck(row, workflows),
    );

    const combined = await this.http.workspaceGet<{
      statuses?: GitHubCommitStatusRow[];
    }>(
      `https://api.github.com/repos/${repoFullName}/commits/${headSha}/status`,
      accessToken,
      'pull request commit status',
    );

    for (const status of combined?.statuses ?? []) {
      checks.push(toStatusCheck(status));
    }

    await this.attachAnnotations(accessToken, repoFullName, checks);

    return checks;
  }

  /**
   * Which workflow each check suite of a commit belongs to.
   *
   * Fail-soft by design: this only adds a label to checks that are already in
   * hand, so a failed lookup must never take the pull request detail down with
   * it. An empty map leaves `workflowName` and `event` null.
   */
  private async workflowsByCheckSuite(
    accessToken: string,
    repoFullName: string,
    headSha: string,
  ): Promise<Map<number, CheckWorkflowInfo>> {
    try {
      const payload = await this.http.workspaceGet<{
        workflow_runs?: GitHubCheckSuiteRunRow[];
      }>(
        `https://api.github.com/repos/${repoFullName}/actions/runs?head_sha=${headSha}&per_page=100`,
        accessToken,
        'workflow runs for a commit',
      );
      return indexWorkflowRunsByCheckSuite(payload?.workflow_runs ?? []);
    } catch (error) {
      this.logger.warn(
        `Could not map checks to workflows for ${repoFullName}@${headSha}: ${String(error)}`,
      );
      return new Map();
    }
  }

  /**
   * Attach the errors GitHub recorded to the failed check runs, in place.
   *
   * Only failed runs, and only the first few: each is a request, and a
   * passing check has nothing to explain. Fail-soft per check: a token
   * without `checks: read` makes every lookup fail, and the pull request must
   * still render, just without the extra detail.
   */
  private async attachAnnotations(
    accessToken: string,
    repoFullName: string,
    checks: GitHubPullRequestCheck[],
  ): Promise<void> {
    const failed = checks.filter(isFailedCheck).slice(0, MAX_ANNOTATED_CHECKS);

    await Promise.all(
      failed.map(async (check) => {
        try {
          const rows = await this.http.workspaceGet<GitHubAnnotationRow[]>(
            `https://api.github.com/repos/${repoFullName}/check-runs/${String(check.id)}/annotations?per_page=50`,
            accessToken,
            'check run annotations',
          );
          if (rows) {
            check.annotations = toCodeAnnotations(rows);
          }
        } catch (error) {
          this.logger.warn(
            `Could not read annotations for check ${String(check.id)} in ${repoFullName}: ${String(error)}`,
          );
        }
      }),
    );
  }

  /**
   * Ask GitHub to merge a pull request.
   *
   * A refusal is returned, not thrown, when GitHub explains it: 405 is
   * "not mergeable" (a protection rule, a conflict) and 409 is "the head moved
   * since you looked". Both are answers a person can act on, and turning them
   * into a 502 would lose the sentence that says which one it was. Anything
   * else is a genuine transport failure and still throws.
   */
  async mergePullRequest(
    accessToken: string,
    repoFullName: string,
    pullNumber: number,
    options: { method?: 'merge' | 'squash' | 'rebase'; sha?: string } = {},
  ): Promise<GitHubMergeResult> {
    const body: Record<string, string> = {
      merge_method: options.method ?? 'merge',
    };
    if (options.sha) body['sha'] = options.sha;

    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${repoFullName}/pulls/${String(pullNumber)}/merge`,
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

    const text = await response.text();

    if (response.status === 405 || response.status === 409) {
      let message = text;
      try {
        const parsed = JSON.parse(text) as { message?: string };
        if (parsed.message) message = parsed.message;
      } catch {
        // Leave the raw body: an unparseable refusal is still the reason.
      }
      return { merged: false, message, sha: null };
    }

    // The merge is made with the person's own token, so a revoked sign-in or
    // missing write access is theirs to act on, not a gateway failure.
    const refusal = userWriteRefusal(
      response.status,
      response.headers?.get('x-ratelimit-remaining') === '0',
      repoFullName,
    );
    if (refusal) {
      return { merged: false, message: refusal, sha: null };
    }

    if (!response.ok) {
      throw new BadGatewayException(
        `GitHub merge failed (${String(response.status)}): ${text.slice(0, 300)}`,
      );
    }

    const parsed = JSON.parse(text) as {
      merged?: boolean;
      message?: string;
      sha?: string;
    };

    return {
      merged: parsed.merged === true,
      message: parsed.message ?? 'Merged.',
      sha: parsed.sha ?? null,
    };
  }

  async findOpenPullRequest(
    accessToken: string,
    repoFullName: string,
    head: string,
    base: string,
  ): Promise<GitHubPullRequestSummary | null> {
    // GitHub's `head` filter wants `owner:branch`, even inside the same
    // repository; a bare branch name is silently ignored and matches every
    // open pull request.
    const owner = repoFullName.split('/')[0] ?? '';
    const params = new URLSearchParams({
      state: 'open',
      head: `${owner}:${head}`,
      base,
      per_page: '1',
    });

    const payload = await this.http.workspaceGet<GitHubPullRequestRow[]>(
      `https://api.github.com/repos/${repoFullName}/pulls?${params.toString()}`,
      accessToken,
      'open pull request lookup',
    );

    const first = payload?.[0];
    return first ? toPullRequestSummary(first) : null;
  }

  /**
   * Open a pull request on a person's behalf.
   *
   * 422 is GitHub's validation refusal — no commits between the branches, a
   * pull request that already exists, a missing branch — and is returned with
   * GitHub's own sentence. 401 is a revoked or replaced sign-in, answered
   * with "sign in again". 403 and 404 are the token's owner lacking write
   * access (GitHub answers 404 for a private repository it will not reveal),
   * which is also an answer for that person. Anything else is a transport
   * failure and throws.
   */
  async openPullRequest(
    accessToken: string,
    repoFullName: string,
    input: GitHubOpenPullRequestInput,
  ): Promise<GitHubOpenPullRequestResult> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${repoFullName}/pulls`,
      {
        method: 'POST',
        headers: {
          ...this.http.workspaceHeaders(accessToken),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: input.title,
          head: input.head,
          base: input.base,
          ...(input.body ? { body: input.body } : {}),
          draft: input.draft === true,
        }),
      },
    );

    const text = await response.text();

    if (response.status === 422) {
      return { created: false, message: validationMessage(text) };
    }

    const refusal = userWriteRefusal(
      response.status,
      response.headers?.get('x-ratelimit-remaining') === '0',
      repoFullName,
    );
    if (refusal) {
      return { created: false, message: refusal };
    }

    if (!response.ok) {
      throw new BadGatewayException(
        `GitHub pull request creation failed (${String(response.status)}): ${text.slice(0, 300)}`,
      );
    }

    return {
      created: true,
      pullRequest: toPullRequestSummary(
        JSON.parse(text) as GitHubPullRequestRow,
      ),
    };
  }
}
