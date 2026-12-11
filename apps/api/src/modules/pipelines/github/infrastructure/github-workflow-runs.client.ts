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

export class GithubWorkflowRunsClient {
  constructor(
    private readonly http: GithubHttp,
    private readonly tokens: GithubAppTokens,
  ) {}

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

    if (response.status === 410) {
      return { status: 'expired' };
    }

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
