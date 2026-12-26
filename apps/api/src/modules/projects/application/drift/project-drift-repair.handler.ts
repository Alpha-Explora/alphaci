import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

import {
  DEPLOYMENT_CAPABILITY_RESOLVER,
  type CapabilityResolverPort,
} from '#kernel/composition/capability-resolver.port.js';
import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import {
  CI_PROJECT_PORT,
  type CiProjectPort,
} from '#kernel/ports/ci-project.port';
import {
  DEPLOYMENT_DRIFT_FINDINGS_STORE,
  DEPLOYMENT_TARGET_DELETION,
  type DeploymentDriftFindingsStore,
  type DeploymentTargetDeletion,
  type ProjectDriftFinding,
  type ProjectDriftRepairAction,
  type ProjectDriftRepairResponse,
} from '#kernel/ports/deployment-runtime.port';
import { NotificationEventPublisher } from '#kernel/events/platform-event-publisher.js';
import {
  GITHUB_PROJECT_PORT,
  type GithubProjectPort,
} from '#kernel/ports/github.port';
import {
  findStaleCiWorkflowFiles,
  isReachableFromGithubRunners,
  resolvePlatformBaseUrl,
  type StaleCiWorkflowFile,
} from '#kernel/config/ci-api-base-url';
import {
  PROTECTED_BRANCHES,
  WORKING_BRANCH,
  projectPipelineBranches,
} from '#kernel/config/pipeline-branches';
import {
  canCreatePullRequest,
  canManageProjectLifecycle,
} from '#kernel/rules/persona-access.rules';
import { canRepairBranchProtection } from '../../domain/drift-repair-access.rules';
import { assertPipelineSetUp } from '../../domain/pipeline-setup.rules';
import { ProjectsRepository } from '../../infrastructure/projects.repository';
import { ProjectWorkflowsService } from '../workflows/project-workflows.service';
import { forbidden } from '#kernel/http/coded-errors';

const GENERATED_PR_HEAD = 'alphaci/drift-repair';

const CI_REPAIR_BRANCH = 'alphaci/repair-ci-api-url';
const CI_REPAIR_TITLE = 'ci: point ALPHACI checks at the public API URL';
const CI_REPAIR_BODY =
  "This repository's CI workflows still point at an old AlphaCI address. This pull request points them at this deployment. The repository secrets were already reset.";
const CI_REPAIR_PERMISSIONS = {
  contents: 'write',
  workflows: 'write',
  pull_requests: 'write',
  secrets: 'write',
} as const;

type DriftRepairContext = {
  projectId: string;
  findingId: string;
  userId: string;
  action: ProjectDriftRepairAction;
  githubAccessToken: string | null;
  finding: ProjectDriftFinding;
};

@Injectable()
export class ProjectDriftRepairService {
  constructor(
    private readonly projectsRepository: ProjectsRepository,
    @Inject(DEPLOYMENT_DRIFT_FINDINGS_STORE)
    private readonly findingsRepository: DeploymentDriftFindingsStore,
    @Inject(CI_PROJECT_PORT)
    private readonly ciService: CiProjectPort,
    @Inject(DEPLOYMENT_TARGET_DELETION)
    private readonly deploymentTargetsRepository: DeploymentTargetDeletion,
    private readonly projectWorkflowsService: ProjectWorkflowsService,
    private readonly auditEventsService: AuditEventPublisher,
    private readonly notificationEventsService: NotificationEventPublisher,
    @Inject(DEPLOYMENT_CAPABILITY_RESOLVER)
    private readonly capabilityResolver: CapabilityResolverPort,
    @Inject(GITHUB_PROJECT_PORT)
    private readonly githubService: GithubProjectPort,
  ) {}

  async repair(
    projectId: string,
    findingId: string,
    userId: string,
    action: ProjectDriftRepairAction,
    githubAccessToken: string | null,
  ): Promise<ProjectDriftRepairResponse> {
    const project = await this.projectsRepository.findByIdAndUser(
      projectId,
      userId,
    );
    if (!project) {
      throw new NotFoundException('Project not found');
    }
    assertPipelineSetUp(project);

    if (!this.enabled()) {
      return this.disabled(findingId, action, 'Drift repair is disabled');
    }

    const finding = await this.findingsRepository.findByIdForProject(
      projectId,
      findingId,
    );
    if (!finding) {
      throw new NotFoundException('Drift finding not found');
    }
    if (finding.status !== 'active') {
      throw new BadRequestException('Drift finding is not active');
    }

    if (this.requiresLiveProvider(finding)) {
      return this.disabled(
        findingId,
        action,
        'Live provider activation required',
      );
    }

    const ctx: DriftRepairContext = {
      projectId,
      findingId,
      userId,
      action,
      githubAccessToken,
      finding,
    };

    switch (action) {
      case 'mark_ignored':
        await this.assertLifecycleRole(ctx);
        return this.markIgnored(ctx);
      case 'rotate_ci_token':
        await this.assertLifecycleRole(ctx);
        return this.rotateCiToken(ctx);
      case 'detach_target':
        await this.assertLifecycleRole(ctx);
        return this.detachTarget(ctx);
      case 'repair_branch_protection':
        return this.repairBranchProtection(ctx, project.repo_full_name);
      case 'repair_ci_api_url':
        await this.assertLifecycleRole(ctx);
        return this.repairCiApiUrl(ctx, project.repo_full_name);
      case 'regenerate_workflow_preview':
        await this.assertPullRequestRole(ctx);
        return this.regenerateWorkflowPreview(ctx);
      case 'create_workflow_update_pr':
        await this.assertPullRequestRole(ctx);
        return this.createWorkflowUpdatePr(ctx);
      default:
        throw new BadRequestException('Unsupported repair action');
    }
  }

  private async assertLifecycleRole(ctx: DriftRepairContext): Promise<void> {
    const role = await this.projectsRepository.findAppRole(ctx.userId);
    if (!canManageProjectLifecycle(role)) {
      throw forbidden(
        'PROJECT_ROLE_FORBIDDEN',
        'Only a lead or admin may apply this drift repair.',
      );
    }
  }

  private async assertPullRequestRole(ctx: DriftRepairContext): Promise<void> {
    const role = await this.projectsRepository.findAppRole(ctx.userId);
    if (!canCreatePullRequest(role, WORKING_BRANCH, GENERATED_PR_HEAD)) {
      throw forbidden(
        'PROJECT_ROLE_FORBIDDEN',
        'Your role cannot open workflow pull requests.',
      );
    }
  }

  private async markIgnored(
    ctx: DriftRepairContext,
  ): Promise<ProjectDriftRepairResponse> {
    await this.findingsRepository.markStatus(ctx.findingId, 'ignored');
    await this.recordRepairEvent({
      userId: ctx.userId,
      projectId: ctx.projectId,
      eventCode: 'drift_repair_completed',
      title: 'Drift finding ignored',
      body: ctx.finding.message,
      metadata: {
        findingId: ctx.findingId,
        action: ctx.action,
        findingCode: ctx.finding.code,
      },
    });
    return this.completed(ctx.findingId, ctx.action, 'Finding marked ignored');
  }

  private async repairBranchProtection(
    ctx: DriftRepairContext,
    repoFullName: string,
  ): Promise<ProjectDriftRepairResponse> {
    const role = await this.projectsRepository.findAppRole(ctx.userId);
    if (!canRepairBranchProtection(role)) {
      throw new ForbiddenException(
        'Only a team lead or admin can repair branch protection',
      );
    }
    this.assertCode(
      ctx.finding,
      [
        'branch_protection_missing',
        'branch_force_push_allowed',
        'branch_deletion_allowed',
      ],
      ctx.action,
    );
    const branch = ctx.finding.details['branch'];
    const protectedBranches: readonly string[] = PROTECTED_BRANCHES;
    if (typeof branch !== 'string' || !protectedBranches.includes(branch)) {
      throw new BadRequestException('Finding does not name a protected branch');
    }
    const [owner, repo] = repoFullName.split('/');
    if (!ctx.githubAccessToken || !owner || !repo) {
      throw new BadRequestException(
        'A GitHub session is required to repair branch protection',
      );
    }
    const outcome = await this.githubService.ensurePullRequestProtection(
      ctx.githubAccessToken,
      owner,
      repo,
      branch,
    );
    if (outcome.status === 'failed' || outcome.status === 'missing') {
      throw new BadGatewayException(
        outcome.status === 'missing'
          ? `Branch ${branch} does not exist, so protection was not applied.`
          : `Branch protection could not be applied to ${branch}: ${outcome.error ?? 'GitHub refused the rule'}`,
      );
    }
    await this.findingsRepository.markStatus(ctx.findingId, 'resolved');
    await this.recordRepairEvent({
      userId: ctx.userId,
      projectId: ctx.projectId,
      eventCode: 'drift_repair_completed',
      title: 'Branch protection re-applied',
      body: `Protection was re-applied to ${branch}.`,
      metadata: {
        findingId: ctx.findingId,
        action: ctx.action,
        findingCode: ctx.finding.code,
        branch,
      },
    });
    return this.completed(
      ctx.findingId,
      ctx.action,
      'Branch protection re-applied',
      { branch },
    );
  }

  private async rotateCiToken(
    ctx: DriftRepairContext,
  ): Promise<ProjectDriftRepairResponse> {
    this.assertCode(
      ctx.finding,
      ['ci_token_missing', 'ci_token_revoked'],
      ctx.action,
    );
    const result = await this.ciService.issueProjectToken(ctx.projectId);
    await this.findingsRepository.markStatus(ctx.findingId, 'resolved');
    await this.recordRepairEvent({
      userId: ctx.userId,
      projectId: ctx.projectId,
      eventCode: 'ci_token_rotated',
      title: 'CI token rotated',
      body: 'A project CI token was rotated in ALPHACI.',
      metadata: {
        findingId: ctx.findingId,
        action: ctx.action,
        findingCode: ctx.finding.code,
        tokenPrefix: result.tokenPrefix,
      },
    });
    return this.completed(
      ctx.findingId,
      ctx.action,
      'CI token rotated in ALPHACI',
      {
        tokenPrefix: result.tokenPrefix,
      },
    );
  }

  private async detachTarget(
    ctx: DriftRepairContext,
  ): Promise<ProjectDriftRepairResponse> {
    this.assertCode(
      ctx.finding,
      ['deployment_target_metadata_missing', 'provider_target_missing_live'],
      ctx.action,
    );
    if (!ctx.finding.targetId) {
      throw new BadRequestException('Finding is not associated with a target');
    }
    const detached =
      await this.deploymentTargetsRepository.deleteDeploymentTargetForUser(
        ctx.projectId,
        ctx.finding.targetId,
        ctx.userId,
      );
    if (!detached) {
      throw new NotFoundException('Deployment target not found');
    }
    await this.findingsRepository.markStatus(ctx.findingId, 'resolved');
    await this.recordRepairEvent({
      userId: ctx.userId,
      projectId: ctx.projectId,
      eventCode: 'drift_repair_completed',
      title: 'Drift repair completed',
      body: 'Deployment target detached from ALPHACI.',
      metadata: {
        findingId: ctx.findingId,
        action: ctx.action,
        findingCode: ctx.finding.code,
        targetId: ctx.finding.targetId,
      },
    });
    return this.completed(
      ctx.findingId,
      ctx.action,
      'Deployment target detached from ALPHACI',
      { targetId: ctx.finding.targetId },
    );
  }

  private async repairCiApiUrl(
    ctx: DriftRepairContext,
    repoFullName: string,
  ): Promise<ProjectDriftRepairResponse> {
    this.assertCode(ctx.finding, ['ci_api_url_stale'], ctx.action);
    const [owner, repo] = repoFullName.split('/');
    if (!owner || !repo) {
      throw new BadRequestException(
        'Project does not name a GitHub repository',
      );
    }
    const apiUrl = resolvePlatformBaseUrl();
    if (!isReachableFromGithubRunners(apiUrl)) {
      throw new ConflictException(
        'This deployment has no public API URL, so CI cannot be pointed at it. Set PLATFORM_PUBLIC_URL to an HTTPS address that GitHub runners can reach.',
      );
    }
    const github = this.githubService;
    await this.assertCanPush(github, ctx.githubAccessToken, repoFullName);
    const token = await this.repairInstallationToken(github, repoFullName);

    const environments = await this.projectsRepository.listProjectEnvironments(
      ctx.projectId,
    );
    const { base } = projectPipelineBranches(environments);
    const baseHead = await github.getBranchHeadSha(token, repoFullName, base);
    if (!baseHead) {
      throw new BadRequestException(
        `Branch ${base} does not exist in ${repoFullName}.`,
      );
    }
    const baseStale = await findStaleCiWorkflowFiles(
      github,
      token,
      repoFullName,
      baseHead,
      apiUrl,
    );

    const reportUrl = `${apiUrl}/api/v1/ci/report`;
    const secrets = ['ALPHACI_API_URL', 'ALPHACI_REPORT_URL'];
    await github.setActionsSecretStrict(
      token,
      owner,
      repo,
      'ALPHACI_API_URL',
      apiUrl,
    );
    await github.setActionsSecretStrict(
      token,
      owner,
      repo,
      'ALPHACI_REPORT_URL',
      reportUrl,
    );

    if (baseStale.length === 0) {
      return this.completed(
        ctx.findingId,
        ctx.action,
        `CI points at ${apiUrl}; ${base} already names it, so no workflow change was needed.`,
        { apiUrl, reportUrl, secrets, baseBranch: base },
      );
    }

    const pullRequest = await this.openWorkflowFixPullRequest(
      github,
      token,
      repoFullName,
      base,
      baseHead,
      baseStale,
    );
    const message = pullRequest.created
      ? `Opened a pull request into ${base}: ${pullRequest.url}`
      : `A pull request into ${base} is already open: ${pullRequest.url}`;
    if (pullRequest.created) {
      await this.recordRepairEvent({
        userId: ctx.userId,
        projectId: ctx.projectId,
        eventCode: 'drift_repair_completed',
        title: 'Drift repair pull request opened',
        body: message,
        metadata: {
          findingId: ctx.findingId,
          action: ctx.action,
          findingCode: ctx.finding.code,
          baseBranch: base,
          pullRequestNumber: pullRequest.number,
          pullRequestUrl: pullRequest.url,
        },
      });
    }
    return this.completed(ctx.findingId, ctx.action, message, {
      apiUrl,
      reportUrl,
      secrets,
      baseBranch: base,
      branch: CI_REPAIR_BRANCH,
      pullRequestUrl: pullRequest.url,
      pullRequestNumber: pullRequest.number,
      files: baseStale.map((file) => file.path),
    });
  }

  private async openWorkflowFixPullRequest(
    github: GithubProjectPort,
    token: string,
    repoFullName: string,
    base: string,
    baseHead: string,
    stale: StaleCiWorkflowFile[],
  ): Promise<{ url: string; number: number; created: boolean }> {
    const existing = await github.getBranchHeadSha(
      token,
      repoFullName,
      CI_REPAIR_BRANCH,
    );
    let replaceExisting = false;
    if (existing) {
      const open = await this.openPullRequestFor(
        github,
        token,
        repoFullName,
        base,
      );
      if (open) return open;
      const comparison = await github.compareBranches(
        token,
        repoFullName,
        base,
        CI_REPAIR_BRANCH,
      );
      if (!comparison || comparison.aheadBy > 0) {
        throw new ConflictException(
          `Branch ${CI_REPAIR_BRANCH} has commits of its own and no open pull request. Delete it on GitHub, then run the repair again.`,
        );
      }
      replaceExisting = true;
    }

    const committed = await github.commitFilesToNewBranch(token, repoFullName, {
      fromBranch: base,
      fromSha: baseHead,
      newBranch: CI_REPAIR_BRANCH,
      message: CI_REPAIR_TITLE,
      files: stale.map(({ path, content }) => ({ path, content })),
      replaceExisting,
    });
    if (!committed.committed) {
      if (committed.reason === 'branch_exists') {
        const open = await this.openPullRequestFor(
          github,
          token,
          repoFullName,
          base,
        );
        if (open) return open;
        throw new ConflictException(
          `Branch ${CI_REPAIR_BRANCH} could not be updated and has no open pull request. Delete it on GitHub, then run the repair again.`,
        );
      }
      if (committed.reason === 'base_moved') {
        throw new ConflictException(
          `${base} moved while the repair was being prepared. Run the repair again.`,
        );
      }
      throw new BadGatewayException(committed.message);
    }

    const opened = await github.openPullRequest(token, repoFullName, {
      title: CI_REPAIR_TITLE,
      head: CI_REPAIR_BRANCH,
      base,
      body: CI_REPAIR_BODY,
    });
    if (!opened.created) {
      throw new BadGatewayException(opened.message);
    }
    return {
      url: opened.pullRequest.htmlUrl,
      number: opened.pullRequest.number,
      created: true,
    };
  }

  private async openPullRequestFor(
    github: GithubProjectPort,
    token: string,
    repoFullName: string,
    base: string,
  ): Promise<{ url: string; number: number; created: boolean } | null> {
    const open = await github.findOpenPullRequest(
      token,
      repoFullName,
      CI_REPAIR_BRANCH,
      base,
    );
    return open
      ? { url: open.htmlUrl, number: open.number, created: false }
      : null;
  }

  private async assertCanPush(
    github: GithubProjectPort,
    userToken: string | null,
    repoFullName: string,
  ): Promise<void> {
    if (!userToken) {
      throw new BadRequestException(
        'A GitHub session is required to repair CI on this repository',
      );
    }
    const access = await github.getRepoPermissions(userToken, repoFullName);
    if (!access.read && access.reason === 'unauthorized') {
      throw new UnauthorizedException(
        'Your GitHub sign-in no longer works. Sign in to GitHub again, then retry.',
      );
    }
    if (!access.read || !(access.push || access.admin)) {
      throw forbidden(
        'REPO_WRITE_REQUIRED',
        'Your GitHub account must be able to push to this repository to apply this repair.',
      );
    }
  }

  private async repairInstallationToken(
    github: GithubProjectPort,
    repoFullName: string,
  ): Promise<string> {
    const token = await github.getRepoInstallationAccessToken(
      repoFullName,
      CI_REPAIR_PERMISSIONS,
    );
    if (!token) {
      throw new BadRequestException(
        'The AlphaCI GitHub App is not installed on this repository, so its CI cannot be repaired from here.',
      );
    }
    return token;
  }

  private async regenerateWorkflowPreview(
    ctx: DriftRepairContext,
  ): Promise<ProjectDriftRepairResponse> {
    this.assertCode(
      ctx.finding,
      ['workflow_files_missing', 'central_workflow_ref_outdated'],
      ctx.action,
    );
    const preview = await this.projectWorkflowsService.previewWorkflowSettings(
      ctx.projectId,
      ctx.userId,
      {},
    );
    await this.recordRepairEvent({
      userId: ctx.userId,
      projectId: ctx.projectId,
      eventCode: 'drift_repair_completed',
      title: 'Drift repair completed',
      body: 'Workflow preview regenerated.',
      metadata: {
        findingId: ctx.findingId,
        action: ctx.action,
        findingCode: ctx.finding.code,
      },
    });
    return this.completed(
      ctx.findingId,
      ctx.action,
      'Workflow preview regenerated',
      {
        workflowFiles: preview?.workflowFiles ?? [],
        validationWarnings: preview?.validationWarnings ?? [],
      },
    );
  }

  private async createWorkflowUpdatePr(
    ctx: DriftRepairContext,
  ): Promise<ProjectDriftRepairResponse> {
    this.assertCode(
      ctx.finding,
      ['workflow_files_missing', 'central_workflow_ref_outdated'],
      ctx.action,
    );
    if (!this.workflowUpdatePrEnabled()) {
      return this.disabled(
        ctx.findingId,
        ctx.action,
        'Workflow update PR creation is disabled',
      );
    }
    const pullRequest =
      await this.projectWorkflowsService.createWorkflowUpdatePullRequest(
        ctx.projectId,
        ctx.userId,
        ctx.githubAccessToken,
        {},
      );
    await this.findingsRepository.markStatus(ctx.findingId, 'resolved');
    await this.recordRepairEvent({
      userId: ctx.userId,
      projectId: ctx.projectId,
      eventCode: 'drift_repair_completed',
      title: 'Drift repair completed',
      body: 'Workflow update PR created from a drift finding.',
      metadata: {
        findingId: ctx.findingId,
        action: ctx.action,
        findingCode: ctx.finding.code,
        pullRequestNumber: pullRequest?.pullRequestNumber ?? null,
        pullRequestUrl: pullRequest?.pullRequestUrl ?? null,
      },
    });
    return this.completed(
      ctx.findingId,
      ctx.action,
      'Workflow update PR created',
      {
        pullRequestUrl: pullRequest?.pullRequestUrl ?? null,
        pullRequestNumber: pullRequest?.pullRequestNumber ?? null,
      },
    );
  }

  private enabled(): boolean {
    return this.capabilityResolver.deployment().has('runtime.drift-repair');
  }

  private workflowUpdatePrEnabled(): boolean {
    return this.capabilityResolver
      .deployment()
      .has('projects.workflow-update-pr');
  }

  private requiresLiveProvider(finding: ProjectDriftFinding): boolean {
    return [
      'github_repo_unreachable',
      'github_secret_missing',
      'provider_env_key_missing_live',
      'provider_target_missing_live',
    ].includes(finding.code);
  }

  private assertCode(
    finding: ProjectDriftFinding,
    supportedCodes: string[],
    action: ProjectDriftRepairAction,
  ) {
    if (!supportedCodes.includes(finding.code)) {
      throw new BadRequestException(
        `Repair action ${action} does not support finding ${finding.code}`,
      );
    }
  }

  private async recordRepairEvent(input: {
    userId: string;
    projectId: string;
    eventCode: string;
    title: string;
    body: string;
    metadata: Record<string, unknown>;
  }): Promise<void> {
    await this.auditEventsService.recordBestEffort({
      actorUserId: input.userId,
      projectId: input.projectId,
      eventCode: input.eventCode,
      message: input.title,
      metadata: input.metadata,
    });
    await this.notificationEventsService.record({
      userId: input.userId,
      projectId: input.projectId,
      eventCode: input.eventCode,
      title: input.title,
      body: input.body,
    });
  }

  private completed(
    findingId: string,
    action: ProjectDriftRepairAction,
    message: string,
    result?: Record<string, unknown>,
  ): ProjectDriftRepairResponse {
    return {
      enabled: true,
      mode: 'local_safe',
      findingId,
      action,
      status: 'completed',
      message,
      ...(result ? { result } : {}),
    };
  }

  private disabled(
    findingId: string,
    action: ProjectDriftRepairAction,
    message: string,
  ): ProjectDriftRepairResponse {
    return {
      enabled: false,
      mode: 'local_safe',
      findingId,
      action,
      status: 'disabled',
      message,
    };
  }
}
