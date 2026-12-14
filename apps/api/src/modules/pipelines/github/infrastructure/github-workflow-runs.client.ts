import { BadGatewayException } from '@nestjs/common';
import type {
  GitHubDispatchWorkflowResult,
  GitHubJobLogResult,
} from '#kernel/ports/github.port';
import type {
  GitHubRunJob,
  GitHubWorkflowRunSummary,
} from './github-workspace.types';
import type { GithubHttp } from './github-http';
import {
  userWriteRefusal,
  validationMessage,
} from './github-workspace.mapping';
import type { GithubAppTokens } from './github-app-tokens';

/**
 * Raw rows from GitHub's REST responses, declared only as far as the workspace
 * reads consume them. Every field is optional: these describe someone else's
 * API, and a missing key must fall back rather than throw.
 */
interface GitHubWorkflowRunRow {
  id: number;
  name?: string;
  display_title?: string;
  head_branch?: string;
  head_sha?: string;
  head_commit?: { message?: string };
  event?: string;
  status?: string;
  conclusion?: string | null;
  run_number?: number;
  run_attempt?: number;
  html_url?: string;
  actor?: { login?: string };
  created_at?: string;
  updated_at?: string;
}

interface GitHubRunJobRow {
  id: number;
  name?: string;
  status?: string;
  conclusion?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  html_url?: string | null;
  steps?: Array<{
    name?: string;
    status?: string;
    conclusion?: string | null;
    number?: number;
    started_at?: string | null;
    completed_at?: string | null;
  }>;
}

/**
 * GitHub Actions runs: listing them with their jobs and logs, and dispatching
 * a workflow.
 */
export class GithubWorkflowRunsClient {
  constructor(
    private readonly http: GithubHttp,
    private readonly tokens: GithubAppTokens,
  ) {}

  /**
   * Workflow runs for a repository, newest first.
   *
   * THIS is the only workspace read a screen may poll.
   *
   * A page of 20 was too small to show a history. One push runs five
   * workflows - access, env guard, quality, package, verify - on each of three
   * branches, so a single logical change can produce fifteen runs, and a
   * repository scaffolded with several commits in a row filled the whole page
   * with one afternoon's work. The runs that fell off the end did not degrade
   * gracefully: `dev` and `uat` read "no runs" while GitHub plainly had runs
   * for both, because the four that were honestly labelled sat at positions 22
   * to 25.
   *
   * 100 is GitHub's own maximum for this endpoint. Page SIZE is free against
   * the rate limit - the cost is one request either way, and this read is
   * polled, so the request count is what matters and it does not change.
   */
  async listWorkflowRuns(
    accessToken: string,
    repoFullName: string,
    branch?: string | null,
    limit = 100,
  ): Promise<GitHubWorkflowRunSummary[]> {
    const params = new URLSearchParams({
      per_page: String(Math.min(limit, 100)),
    });
    if (branch) params.set('branch', branch);

    const payload = await this.http.workspaceGet<{
      workflow_runs?: GitHubWorkflowRunRow[];
    }>(
      `https://api.github.com/repos/${repoFullName}/actions/runs?${params.toString()}`,
      accessToken,
      'workflow run list',
    );

    return (payload?.workflow_runs ?? []).map((run) => ({
      id: run.id,
      name: run.name ?? 'Workflow',
      displayTitle:
        run.display_title ?? run.head_commit?.message?.split('\n')[0] ?? '',
      headBranch: run.head_branch ?? '',
      headSha: run.head_sha ?? '',
      event: run.event ?? '',
      status: run.status ?? 'unknown',
      conclusion: run.conclusion ?? null,
      runNumber: run.run_number ?? 0,
      runAttempt: run.run_attempt ?? 1,
      htmlUrl: run.html_url ?? '',
      actor: run.actor?.login ?? null,
      createdAt: run.created_at ?? '',
      updatedAt: run.updated_at ?? '',
    }));
  }

  /**
   * The newest run of one workflow file on a branch, or null. Used by the live
   * Playwright progress read, which names the verify workflow file directly so
   * it never mistakes another workflow's run for the Playwright one.
   */
  async getLatestWorkflowFileRun(
    accessToken: string,
    repoFullName: string,
    workflowFile: string,
    branch: string,
  ): Promise<GitHubWorkflowRunSummary | null> {
    const params = new URLSearchParams({ branch, per_page: '1' });
    const payload = await this.http.workspaceGet<{
      workflow_runs?: GitHubWorkflowRunRow[];
    }>(
      `https://api.github.com/repos/${repoFullName}/actions/workflows/${encodeURIComponent(workflowFile)}/runs?${params.toString()}`,
      accessToken,
      'workflow file run',
    );
    const run = payload?.workflow_runs?.[0];
    if (!run) return null;
    return {
      id: run.id,
      name: run.name ?? 'Workflow',
      displayTitle:
        run.display_title ?? run.head_commit?.message?.split('\n')[0] ?? '',
      headBranch: run.head_branch ?? '',
      headSha: run.head_sha ?? '',
      event: run.event ?? '',
      status: run.status ?? 'unknown',
      conclusion: run.conclusion ?? null,
      runNumber: run.run_number ?? 0,
      runAttempt: run.run_attempt ?? 1,
      htmlUrl: run.html_url ?? '',
      actor: run.actor?.login ?? null,
      createdAt: run.created_at ?? '',
      updatedAt: run.updated_at ?? '',
    };
  }

  /** One run's jobs and their steps. Loaded on open — never inside a poll. */
  async getWorkflowRunJobs(
    accessToken: string,
    repoFullName: string,
    runId: number,
  ): Promise<GitHubRunJob[]> {
    const payload = await this.http.workspaceGet<{ jobs?: GitHubRunJobRow[] }>(
      `https://api.github.com/repos/${repoFullName}/actions/runs/${String(runId)}/jobs?per_page=100`,
      accessToken,
      'workflow job list',
    );

    return (payload?.jobs ?? []).map((job) => ({
      id: job.id,
      name: job.name ?? '',
      status: job.status ?? 'unknown',
      conclusion: job.conclusion ?? null,
      startedAt: job.started_at ?? null,
      completedAt: job.completed_at ?? null,
      htmlUrl: job.html_url ?? null,
      steps: (job.steps ?? []).map((step) => ({
        name: step.name ?? '',
        status: step.status ?? 'unknown',
        conclusion: step.conclusion ?? null,
        number: step.number ?? 0,
        startedAt: step.started_at ?? null,
        completedAt: step.completed_at ?? null,
      })),
    }));
  }

  /**
   * One job's console output.
   *
   * The largest response in the product, so it is fetched only when a person
   * opens a job, never polled, and capped before it leaves the server. The cap
   * keeps the TAIL: a failing step's reason is at the end of a log, so the end
   * is the part worth keeping when something has to be dropped.
   */
  async getJobLogs(
    accessToken: string,
    repoFullName: string,
    jobId: number,
    maxChars = 200_000,
  ): Promise<GitHubJobLogResult> {
    const response = await this.http.fetchWithRetry(
      `https://api.github.com/repos/${repoFullName}/actions/jobs/${String(jobId)}/logs`,
      { headers: this.http.workspaceHeaders(accessToken), redirect: 'follow' },
    );

    // 410 Gone is normal, not an error: GitHub expires logs after its
    // retention window, and an old run legitimately has none.
    if (response.status === 410) {
      return { status: 'expired' };
    }

    // 403 and 404 are NOT expiry. A token without Actions-read permission gets
    // a 404 on a private repository's logs (GitHub will not confirm they
    // exist) or a 403. Reporting that as "expired" told people the log was
    // gone when it was only unreadable to us. A 403 that is really a rate
    // limit is excluded: it outlasted the retries, is a transport failure, and
    // is handled below.
    const rateLimited =
      response.status === 403 &&
      (response.headers?.get('retry-after') != null ||
        response.headers?.get('x-ratelimit-remaining') === '0');
    if (response.status === 404 || (response.status === 403 && !rateLimited)) {
      return { status: 'no-access' };
    }

    if (!response.ok) {
      const body = await response.text();
      throw new BadGatewayException(
        `GitHub job log read failed (${String(response.status)}): ${body.slice(0, 300)}`,
      );
    }

    const text = await response.text();
    if (text.length <= maxChars) {
      return { status: 'ok', content: text, truncated: false };
    }

    return {
      status: 'ok',
      content: text.slice(text.length - maxChars),
      truncated: true,
    };
  }

  /**
   * Dispatch a workflow_dispatch run on a person's behalf — the first
   * caller of this GitHub endpoint. Used to re-run the verify (Playwright)
   * workflow for a QA run's branch, attributed to the person who asked for
   * it rather than a service token. GitHub answers 204 with no body on
   * success; `workflowFile` is the filename (e.g.
   * "30-alphaci-verify.yml"), not a path.
   */
  async dispatchWorkflow(
    accessToken: string,
    repoFullName: string,
    workflowFile: string,
    ref: string,
    inputs?: Record<string, string>,
  ): Promise<GitHubDispatchWorkflowResult> {
    const dispatch = (body: Record<string, unknown>) =>
      this.http.fetchWithRetry(
        `https://api.github.com/repos/${repoFullName}/actions/workflows/${encodeURIComponent(workflowFile)}/dispatches`,
        {
          method: 'POST',
          headers: {
            ...this.http.workspaceHeaders(accessToken),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        },
      );
    let response = await dispatch(inputs ? { ref, inputs } : { ref });
    // A workflow generated before it declared these inputs refuses them
    // (422 "Unexpected inputs provided"); it reads its addresses from
    // repository variables instead, so dispatch it without them.
    if (inputs && response.status === 422) {
      const text = await response.clone().text();
      if (/unexpected inputs/i.test(text)) {
        response = await dispatch({ ref });
      }
    }

    if (response.status === 401) {
      return {
        dispatched: false,
        reason: 'unauthorized',
        message:
          userWriteRefusal(401, false, repoFullName) ??
          'GitHub no longer accepts your sign-in.',
      };
    }

    if (response.status === 404) {
      return {
        dispatched: false,
        reason: 'not_found',
        message: `No workflow named "${workflowFile}" was found on ${ref} in ${repoFullName}.`,
      };
    }

    if (response.status === 403) {
      const text = await response.text();
      return {
        dispatched: false,
        reason: 'forbidden',
        message: validationMessage(text),
      };
    }

    if (!response.ok) {
      const text = await response.text();
      throw new BadGatewayException(
        `GitHub workflow dispatch failed (${String(response.status)}): ${text.slice(0, 300)}`,
      );
    }

    return { dispatched: true };
  }

  /** Start a workflow_dispatch run; GitHub answers 204 when it accepts it. */
  async dispatchReleaseWorkflow(input: {
    userId: string;
    repoFullName: string;
    workflowFile: string;
    ref: string;
    inputs: Record<string, string>;
  }): Promise<void> {
    const token = await this.tokens.requireInstallationToken(
      input.userId,
      input.repoFullName,
      'its workflow cannot be dispatched',
    );
    const response = await this.http.fetchWithRetry(
      'https://api.github.com/repos/' +
        input.repoFullName +
        '/actions/workflows/' +
        encodeURIComponent(input.workflowFile) +
        '/dispatches',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'cicd-workflow-product',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref: input.ref, inputs: input.inputs }),
      },
    );
    if (!response.ok) {
      throw new BadGatewayException(
        'GitHub refused to dispatch ' +
          input.workflowFile +
          ' on ' +
          input.repoFullName +
          ' (' +
          String(response.status) +
          '): ' +
          (await response.text()),
      );
    }
  }
}
