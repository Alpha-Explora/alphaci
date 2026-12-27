import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

import {
  QA_PROMOTION_TARGET_BRANCH,
  WORKING_BRANCH,
} from '#kernel/config/pipeline-branches';
import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import type {
  GitHubBranchSummary,
  GitHubContentListing,
  GitHubPullRequestCheck,
  GitHubPullRequestFile,
  GitHubRunJob,
} from '#kernel/ports/github.port';
import {
  GITHUB_PROJECT_PORT,
  type GithubProjectPort,
} from '#kernel/ports/github.port';
import {
  canCreateWorkspaceBranch,
  canCreatePullRequest,
  canMergeViaWorkspace,
  visibleBranchesFor,
} from '#kernel/rules/persona-access.rules';
import { ProjectsRepository } from '../../infrastructure/projects.repository';
import {
  conflictCandidates,
  type ConflictCandidate,
} from '../../domain/merge-conflict.rules';
import { DevLeadReviewService } from './dev-lead-review.service';
import { classifyFailureHint } from './classify-failure-hint';
import { extractFailureExcerpt } from './extract-failure-excerpt';
import { forbidden, notFound } from '#kernel/http/coded-errors';
import type {
  ProjectBranchComparisonResponse,
  ProjectBranchesResponse,
  ProjectFileCommitsResponse,
  ProjectJobLogResponse,
  ProjectLogUnavailableReason,
  ProjectPullRequestCreateInput,
  ProjectPullRequestCreateResponse,
  ProjectPullRequestDetailResponse,
  ProjectPullRequestMergeResponse,
  ProjectPullRequestReview,
  ProjectPullRequestReviewInput,
  ProjectPullRequestsResponse,
  ProjectRunFailureEntry,
  ProjectRunFailureLogResponse,
  ProjectWorkflowRunsResponse,
} from '@alphaci/api-contracts';

export type {
  ProjectBranchComparisonResponse,
  ProjectBranchesResponse,
  ProjectFileCommitsResponse,
  ProjectJobLogResponse,
  ProjectLogUnavailableReason,
  ProjectPullRequestConflicts,
  ProjectPullRequestCreateInput,
  ProjectPullRequestCreateResponse,
  ProjectPullRequestDetailResponse,
  ProjectPullRequestMergeResponse,
  ProjectPullRequestsResponse,
  ProjectRunFailureEntry,
  ProjectRunFailureLogResponse,
  ProjectWorkflowRunsResponse,
} from '@alphaci/api-contracts';

const GITHUB_LOG_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_FAILURES_EXPLAINED = 10;
const LOG_FETCH_CONCURRENCY = 3;

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await work(items[index] as T);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => lane()),
  );
  return results;
}

@Injectable()
export class ProjectWorkspaceService {
  private readonly logger = new Logger(ProjectWorkspaceService.name);

  constructor(
    private readonly projectsRepository: ProjectsRepository,
    @Inject(GITHUB_PROJECT_PORT)
    private readonly githubService: GithubProjectPort,
    private readonly auditEventPublisher: AuditEventPublisher,
    private readonly devLeadReviews: DevLeadReviewService,
  ) {}

  async listBranches(
    projectId: string,
    userId: string,
    oauthToken: string | null,
  ): Promise<ProjectBranchesResponse> {
    const { repoFullName, token } = await this.context(
      projectId,
      userId,
      oauthToken,
    );
    const all = await this.githubService.listBranches(token, repoFullName);
    const role = await this.projectsRepository.findAppRole(userId);

    return {
      defaultBranch: this.pickDefaultBranch(all),
      branches: visibleBranchesFor(role, all),
      canCreateBranch: canCreateWorkspaceBranch(role),
    };
  }

  async createBranch(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    branchName: string,
  ): Promise<{ branchName: string; sourceBranch: string }> {
    const { repoFullName, token } = await this.writeContext(
      projectId,
      userId,
      oauthToken,
      'create branches',
    );
    const role = await this.projectsRepository.findAppRole(userId);
    if (!canCreateWorkspaceBranch(role)) {
      throw forbidden(
        'BRANCH_CREATION_FORBIDDEN',
        'Your role cannot create repository branches.',
      );
    }

    const branches = await this.githubService.listBranches(token, repoFullName);
    if (!branches.some((branch) => branch.name === WORKING_BRANCH)) {
      throw new BadRequestException(
        'The dev branch does not exist in this repository.',
      );
    }
    if (branches.some((branch) => branch.name === branchName)) {
      throw new ConflictException('That branch already exists.');
    }

    const [owner, repo] = repoFullName.split('/');
    if (!owner || !repo)
      throw new BadRequestException('Invalid repository name.');
    await this.githubService.createBranch(
      token,
      owner,
      repo,
      branchName,
      WORKING_BRANCH,
    );
    await this.auditEventPublisher.recordBestEffort({
      actorUserId: userId,
      projectId,
      eventCode: 'repository_branch_created',
      message: `Branch ${branchName} created from ${WORKING_BRANCH}`,
      metadata: { branchName, sourceBranch: WORKING_BRANCH },
    });
    return { branchName, sourceBranch: WORKING_BRANCH };
  }

  async listFiles(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    path: string,
    ref: string | null,
  ): Promise<GitHubContentListing> {
    const { repoFullName, token } = await this.context(
      projectId,
      userId,
      oauthToken,
    );

    const resolvedRef =
      ref ??
      this.pickDefaultBranch(
        await this.githubService.listBranches(token, repoFullName),
      );

    return this.githubService.listRepoContents(
      token,
      repoFullName,
      path,
      resolvedRef,
    );
  }

  async listFileCommits(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    path: string,
    ref: string | null,
  ): Promise<ProjectFileCommitsResponse> {
    const { repoFullName, token } = await this.context(
      projectId,
      userId,
      oauthToken,
    );
    const resolvedRef =
      ref ??
      this.pickDefaultBranch(
        await this.githubService.listBranches(token, repoFullName),
      );
    const listing = await this.githubService.listRepoContents(
      token,
      repoFullName,
      path,
      resolvedRef,
    );
    const commits = await this.githubService.listPathCommits(
      token,
      repoFullName,
      resolvedRef,
      listing.file?.path ?? listing.path ?? path,
      listing.entries.map((entry) => entry.path),
    );
    return { path: listing.path ?? path, ref: resolvedRef, ...commits };
  }

  async listWorkflowRuns(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    branch: string | null,
  ): Promise<ProjectWorkflowRunsResponse> {
    const { repoFullName, token } = await this.context(
      projectId,
      userId,
      oauthToken,
    );

    return {
      repoFullName,
      actionsUrl: `https://github.com/${repoFullName}/actions`,
      runs: await this.githubService.listWorkflowRuns(
        token,
        repoFullName,
        branch,
      ),
    };
  }

  async getRunJobs(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    runId: number,
  ): Promise<GitHubRunJob[]> {
    const { repoFullName, token } = await this.context(
      projectId,
      userId,
      oauthToken,
    );
    return this.githubService.getWorkflowRunJobs(token, repoFullName, runId);
  }

  async getRunFailureLog(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    runId: number,
  ): Promise<ProjectRunFailureLogResponse> {
    const { repoFullName, token } = await this.context(
      projectId,
      userId,
      oauthToken,
    );

    const jobs = await this.githubService.getWorkflowRunJobs(
      token,
      repoFullName,
      runId,
    );

    const failedJobs = jobs.filter(
      (job) => job.conclusion === 'failure' || job.conclusion === 'timed_out',
    );

    if (failedJobs.length === 0) {
      return { available: false, reason: 'no-failed-job', failures: [] };
    }

    const explained = failedJobs.slice(0, MAX_FAILURES_EXPLAINED);
    const failures = await mapWithConcurrency(
      explained,
      LOG_FETCH_CONCURRENCY,
      (job) => this.explainFailedJob(token, repoFullName, job),
    );

    const first = failures[0] as ProjectRunFailureEntry;
    const omitted = failedJobs.length - explained.length;

    return {
      available: first.reason === undefined,
      ...(first.reason && { reason: first.reason }),
      jobId: first.jobId,
      jobName: first.jobName,
      ...(first.stepName && { stepName: first.stepName }),
      ...(first.jobUrl && { jobUrl: first.jobUrl }),
      ...(first.reason === undefined && {
        lines: first.lines,
        truncated: first.truncated,
        foundErrorMarker: first.foundErrorMarker,
      }),
      ...(first.hint && { hint: first.hint }),
      failures,
      ...(omitted > 0 && { omittedFailures: omitted }),
    };
  }

  private async explainFailedJob(
    token: string,
    repoFullName: string,
    job: GitHubRunJob,
  ): Promise<ProjectRunFailureEntry> {
    const failedStep = job.steps.find(
      (step) =>
        step.conclusion === 'failure' || step.conclusion === 'timed_out',
    );
    const identity = {
      jobId: job.id,
      jobName: job.name,
      ...(failedStep && { stepName: failedStep.name }),
      ...(job.htmlUrl && { jobUrl: job.htmlUrl }),
    };

    const log = await this.githubService.getJobLogs(
      token,
      repoFullName,
      job.id,
    );

    if (log.status !== 'ok') {
      return {
        ...identity,
        lines: [],
        truncated: false,
        foundErrorMarker: false,
        reason: this.logUnavailableReason(log.status, job),
      };
    }

    const excerpt = extractFailureExcerpt(log.content);
    const hint = classifyFailureHint(excerpt.lines);

    return {
      ...identity,
      lines: excerpt.lines,
      truncated: excerpt.truncated || log.truncated,
      foundErrorMarker: excerpt.foundErrorMarker,
      ...(hint && { hint }),
    };
  }

  private logUnavailableReason(
    status: 'expired' | 'no-access',
    job: GitHubRunJob,
  ): ProjectLogUnavailableReason {
    if (status === 'expired') return 'log-expired';

    const finishedAt = job.completedAt ? Date.parse(job.completedAt) : NaN;
    return Number.isFinite(finishedAt) &&
      Date.now() - finishedAt > GITHUB_LOG_RETENTION_MS
      ? 'log-expired'
      : 'log-no-access';
  }

  async getJobLog(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    jobId: number,
  ): Promise<ProjectJobLogResponse> {
    const { repoFullName, token } = await this.context(
      projectId,
      userId,
      oauthToken,
    );

    const log = await this.githubService.getJobLogs(token, repoFullName, jobId);

    if (log.status !== 'ok') {
      return {
        available: false,
        content: '',
        truncated: false,
        reason: log.status === 'expired' ? 'log-expired' : 'log-no-access',
      };
    }

    return { available: true, content: log.content, truncated: log.truncated };
  }

  async getPullRequestDetail(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    pullNumber: number,
    viewerLogin: string | null,
  ): Promise<ProjectPullRequestDetailResponse> {
    const { repoFullName, token } = await this.context(
      projectId,
      userId,
      oauthToken,
    );

    const pullRequest = await this.githubService.getPullRequest(
      token,
      repoFullName,
      pullNumber,
    );

    if (!pullRequest) {
      throw new NotFoundException(
        `Pull request #${String(pullNumber)} was not found in ${repoFullName}.`,
      );
    }

    const checks = await this.readChecks(
      [token, oauthToken],
      repoFullName,
      pullRequest.headSha,
    );

    return {
      repoFullName,
      pullRequest,
      checks: checks ?? [],
      checksUnavailable: checks === null,
      viewerIsAuthor:
        viewerLogin != null &&
        pullRequest.author != null &&
        viewerLogin === pullRequest.author,
      conflicts:
        pullRequest.mergeableState === 'dirty'
          ? await this.readConflicts(token, repoFullName, pullRequest)
          : null,
      review: await this.devLeadReviews.describe({
        projectId,
        userId,
        token,
        repoFullName,
        pullRequest,
      }),
    };
  }

  private async readChecks(
    tokens: ReadonlyArray<string | null>,
    repoFullName: string,
    headSha: string,
  ): Promise<GitHubPullRequestCheck[] | null> {
    if (!headSha) return [];
    for (const token of new Set(tokens)) {
      if (!token) continue;
      try {
        return await this.githubService.getPullRequestChecks(
          token,
          repoFullName,
          headSha,
        );
      } catch (error) {
        this.logger.warn(
          `Could not read the checks of ${repoFullName}: ${String(error)}`,
        );
      }
    }
    return null;
  }

  private async readConflicts(
    token: string,
    repoFullName: string,
    pullRequest: { baseRef: string; headRef: string },
  ): Promise<{ files: ConflictCandidate[]; truncated: boolean } | null> {
    try {
      const [head, base] = await Promise.all([
        this.githubService.compareBranches(
          token,
          repoFullName,
          pullRequest.baseRef,
          pullRequest.headRef,
        ),
        this.githubService.compareBranches(
          token,
          repoFullName,
          pullRequest.headRef,
          pullRequest.baseRef,
        ),
      ]);
      if (!head || !base) return null;
      return {
        files: conflictCandidates(head.files, base.files),
        truncated: head.filesTruncated || base.filesTruncated,
      };
    } catch {
      return null;
    }
  }

  async mergePullRequest(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    pullNumber: number,
    method: 'merge' | 'squash' | 'rebase',
    overrideReason?: string,
  ): Promise<ProjectPullRequestMergeResponse> {
    const { repoFullName, token } = await this.writeContext(
      projectId,
      userId,
      oauthToken,
      'merge pull requests',
    );

    const pullRequest = await this.githubService.getPullRequest(
      token,
      repoFullName,
      pullNumber,
    );
    if (!pullRequest) {
      throw new NotFoundException(
        `Pull request #${String(pullNumber)} was not found in ${repoFullName}.`,
      );
    }

    if (pullRequest.baseRef === QA_PROMOTION_TARGET_BRANCH) {
      throw forbidden(
        'MAIN_MERGE_VIA_QA_STUDIO',
        'Merges into main go through QA Studio (Ready for production).',
      );
    }

    const role = await this.projectsRepository.findAppRole(userId);
    if (!canMergeViaWorkspace(role, pullRequest.baseRef, pullRequest.headRef)) {
      throw role === 'member'
        ? this.prRouteRestricted()
        : forbidden(
            'PR_ROLE_FORBIDDEN',
            'Your role cannot merge pull requests in this project.',
          );
    }

    const clearance = await this.devLeadReviews.clearForMerge(
      { projectId, userId, token, repoFullName, pullRequest },
      overrideReason,
    );

    const result = await this.githubService.mergePullRequest(
      token,
      repoFullName,
      pullNumber,
      { method, ...(clearance && { sha: pullRequest.headSha }) },
    );

    if (result.merged) {
      await this.auditEventPublisher.recordBestEffort({
        actorUserId: userId,
        projectId,
        eventCode: 'pull_request_merged',
        message: `Pull request #${String(pullNumber)} merged (${method})`,
        metadata: { pullRequestNumber: pullNumber, method, sha: result.sha },
      });
      if (clearance?.overrideReason) {
        await this.auditEventPublisher.recordBestEffort({
          actorUserId: userId,
          projectId,
          eventCode: 'pull_request_approval_overridden',
          message: `Pull request #${String(pullNumber)} merged without the dev lead's approval: ${clearance.overrideReason}`,
          metadata: {
            pullRequestNumber: pullNumber,
            overrideReason: clearance.overrideReason,
          },
        });
      }
    }

    return result;
  }

  async reviewPullRequest(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    pullNumber: number,
    input: ProjectPullRequestReviewInput,
  ): Promise<ProjectPullRequestReview> {
    const { repoFullName, token } = await this.writeContext(
      projectId,
      userId,
      oauthToken,
      'review pull requests',
    );
    const pullRequest = await this.githubService.getPullRequest(
      token,
      repoFullName,
      pullNumber,
    );
    if (!pullRequest) {
      throw notFound(
        'PULL_REQUEST_NOT_FOUND',
        `Pull request #${String(pullNumber)} was not found in ${repoFullName}.`,
      );
    }
    return this.devLeadReviews.submit(
      { projectId, userId, token, repoFullName, pullRequest },
      input,
    );
  }

  async compareBranches(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    base: string,
    head: string,
  ): Promise<ProjectBranchComparisonResponse> {
    this.requireDistinctBranches(base, head);
    const { repoFullName, token } = await this.context(
      projectId,
      userId,
      oauthToken,
    );

    const [comparison, existingPullRequest] = await Promise.all([
      this.githubService.compareBranches(token, repoFullName, base, head),
      this.githubService.findOpenPullRequest(token, repoFullName, head, base),
    ]);

    if (!comparison) {
      throw new NotFoundException(
        `Branch '${base}' or '${head}' does not exist in ${repoFullName}.`,
      );
    }

    return { repoFullName, base, head, comparison, existingPullRequest };
  }

  async createPullRequest(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    input: ProjectPullRequestCreateInput,
  ): Promise<ProjectPullRequestCreateResponse> {
    const title = input.title.trim();
    if (!title) {
      throw new BadRequestException('A pull request needs a title.');
    }
    this.requireDistinctBranches(input.base, input.head);

    const { repoFullName, token } = await this.writeContext(
      projectId,
      userId,
      oauthToken,
    );

    if (input.base === QA_PROMOTION_TARGET_BRANCH) {
      throw forbidden(
        'MAIN_PR_RESTRICTED',
        'Pull requests into main are opened by the promotion flow and merged from QA Studio.',
      );
    }

    const role = await this.projectsRepository.findAppRole(userId);
    if (!canCreatePullRequest(role, input.base, input.head)) {
      throw role === 'member'
        ? this.prRouteRestricted()
        : forbidden(
            'PR_ROLE_FORBIDDEN',
            'Your role cannot open pull requests in this project.',
          );
    }

    const result = await this.githubService.openPullRequest(
      token,
      repoFullName,
      {
        title,
        base: input.base,
        head: input.head,
        ...(input.body?.trim() ? { body: input.body } : {}),
        draft: input.draft === true,
      },
    );

    if (result.created) {
      await this.auditEventPublisher.recordBestEffort({
        actorUserId: userId,
        projectId,
        eventCode: 'pull_request_created',
        message: `Pull request #${String(result.pullRequest.number)} opened: ${input.head} → ${input.base}`,
        metadata: {
          pullRequestNumber: result.pullRequest.number,
          pullRequestUrl: result.pullRequest.htmlUrl,
          base: input.base,
          head: input.head,
          draft: input.draft === true,
        },
      });
      await this.devLeadReviews.requestReview({
        projectId,
        userId,
        pullRequest: result.pullRequest,
      });
    }

    return result;
  }

  async listPullRequests(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    state: 'open' | 'closed' | 'all',
  ): Promise<ProjectPullRequestsResponse> {
    const { repoFullName, token } = await this.context(
      projectId,
      userId,
      oauthToken,
    );

    return {
      repoFullName,
      pullsUrl: `https://github.com/${repoFullName}/pulls`,
      pullRequests: await this.githubService.listPullRequests(
        token,
        repoFullName,
        state,
      ),
    };
  }

  async getPullRequestFiles(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    pullNumber: number,
  ): Promise<GitHubPullRequestFile[]> {
    const { repoFullName, token } = await this.context(
      projectId,
      userId,
      oauthToken,
    );
    return this.githubService.getPullRequestFiles(
      token,
      repoFullName,
      pullNumber,
    );
  }

  private async context(
    projectId: string,
    userId: string,
    oauthToken: string | null,
  ): Promise<{ repoFullName: string; token: string }> {
    const row = await this.projectsRepository.findByIdAndUser(
      projectId,
      userId,
    );
    if (!row) {
      throw new NotFoundException('Project not found');
    }

    const token =
      (await this.enforcedOrgToken(row.repo_full_name)) ??
      (await this.githubService.getInstallationAccessTokenForUserRepo(
        userId,
        row.repo_full_name,
      )) ??
      oauthToken;

    if (!token) {
      throw new UnauthorizedException(
        'No usable GitHub token found. Link the GitHub App installation or re-authenticate via GitHub OAuth.',
      );
    }

    return { repoFullName: row.repo_full_name, token };
  }

  private async writeContext(
    projectId: string,
    userId: string,
    oauthToken: string | null,
    action = 'open pull requests',
  ): Promise<{ repoFullName: string; token: string }> {
    const row = await this.projectsRepository.findByIdAndUser(
      projectId,
      userId,
    );
    if (!row) {
      throw new NotFoundException('Project not found');
    }

    if (!oauthToken) {
      throw new UnauthorizedException(
        `Your GitHub sign-in has expired. Sign in again to ${action}.`,
      );
    }

    return { repoFullName: row.repo_full_name, token: oauthToken };
  }

  private requireDistinctBranches(base: string, head: string): void {
    if (base === head) {
      throw new BadRequestException(
        'Choose two different branches to compare.',
      );
    }
  }

  private async enforcedOrgToken(repoFullName: string): Promise<string | null> {
    const enforcedOrg = this.githubService.getEnforcedOrg();
    if (!enforcedOrg) {
      return null;
    }

    const owner = repoFullName.split('/')[0];
    if (owner?.toLowerCase() !== enforcedOrg.toLowerCase()) {
      return null;
    }

    try {
      const context =
        await this.githubService.getOrganizationProvisioningContextByLogin(
          enforcedOrg,
        );
      return context.accessToken;
    } catch (error) {
      this.logger.warn(
        `Could not resolve the ${enforcedOrg} installation for ${repoFullName}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  private pickDefaultBranch(branches: GitHubBranchSummary[]): string {
    const preferred = ['main', 'master', 'develop'];
    for (const name of preferred) {
      if (branches.some((branch) => branch.name === name)) return name;
    }
    return branches[0]?.name ?? 'main';
  }

  private prRouteRestricted(): ForbiddenException {
    return forbidden(
      'PR_ROUTE_RESTRICTED',
      'Developers open pull requests from a feature branch into dev, and from dev into uat.',
    );
  }
}
