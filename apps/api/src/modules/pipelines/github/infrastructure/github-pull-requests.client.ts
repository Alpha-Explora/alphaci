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
  GitHubReviewResult,
} from '#kernel/ports/github.port';
import type {
  GitHubPullRequestReview,
  GitHubReviewState,
} from '@alphaci/api-contracts';
import { unavailable } from '#kernel/http/coded-errors';
import { jsonMessage } from '#kernel/text/json';
import type { GithubHttp } from './github-http';

interface GitHubPullRequestResponse {
  number?: number;
  html_url?: string;
}

interface GitHubReviewRow {
  user?: { login?: string } | null;
  state?: string;
  commit_id?: string | null;
  body?: string | null;
  submitted_at?: string | null;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 10;

function toReview(row: GitHubReviewRow): GitHubPullRequestReview {
  return {
    author: row.user?.login ?? null,
    state: (row.state ?? 'pending').toLowerCase() as GitHubReviewState,
    commitSha: row.commit_id ?? null,
    body: row.body?.trim() ? row.body : null,
    submittedAt: row.submitted_at ?? null,
  };
}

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

  async getPullRequestFiles(
    accessToken: string,
    repoFullName: string,
    pullNumber: number,
  ): Promise<GitHubPullRequestFile[]> {
    const rows = await this.everyPage<GitHubPullRequestFileRow>(
      `https://api.github.com/repos/${repoFullName}/pulls/${String(pullNumber)}/files`,
      accessToken,
      'pull request file list',
    );
    return rows.map((file) => toPullRequestFile(file));
  }

  private async everyPage<T>(
    url: string,
    accessToken: string,
    what: string,
  ): Promise<T[]> {
    const rows: T[] = [];
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const batch =
        (await this.http.workspaceGet<T[]>(
          `${url}?per_page=${String(PAGE_SIZE)}&page=${String(page)}`,
          accessToken,
          what,
        )) ?? [];
      rows.push(...batch);
      if (batch.length < PAGE_SIZE) break;
    }
    return rows;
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

  async listPullRequestReviews(
    accessToken: string,
    repoFullName: string,
    pullNumber: number,
  ): Promise<GitHubPullRequestReview[]> {
    const rows = await this.everyPage<GitHubReviewRow>(
      `https://api.github.com/repos/${repoFullName}/pulls/${String(pullNumber)}/reviews`,
      accessToken,
      'pull request reviews',
    );
    return rows.map((row) => toReview(row));
  }

  async submitPullRequestReview(
    accessToken: string,
    repoFullName: string,
    pullNumber: number,
    input: { approve: boolean; commitSha: string; note: string },
  ): Promise<GitHubReviewResult> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${repoFullName}/pulls/${String(pullNumber)}/reviews`,
      {
        method: 'POST',
        headers: {
          ...this.http.workspaceHeaders(accessToken),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          event: input.approve ? 'APPROVE' : 'REQUEST_CHANGES',
          commit_id: input.commitSha,
          ...(input.note ? { body: input.note } : {}),
        }),
      },
    );
    const text = await response.text();
    if (response.status === 422) {
      return { submitted: false, message: validationMessage(text) };
    }
    const refusal = userWriteRefusal(
      response.status,
      response.headers?.get('x-ratelimit-remaining') === '0',
      repoFullName,
    );
    if (refusal) return { submitted: false, message: refusal };
    if (!response.ok) {
      throw unavailable(
        'GITHUB_REVIEW_FAILED',
        `GitHub review failed (${String(response.status)}): ${text.slice(0, 300)}`,
      );
    }
    return {
      submitted: true,
      message: input.approve ? 'Approved.' : 'Changes requested.',
    };
  }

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
      const message = jsonMessage(text) || text;
      return { merged: false, message, sha: null };
    }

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
