import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AppConfig } from '#kernel/config/app.config';
import { PROTECTED_BRANCHES } from '#kernel/config/pipeline-branches';
import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import {
  GITHUB_PROJECT_PORT,
  type GithubBranchProtectionStatus,
  type GithubBranchesPort,
  type GithubGovernancePort,
} from '#kernel/ports/github.port';
import { assertPipelineSetUp } from '../../domain/pipeline-setup.rules';
import { ProjectsRepository } from '../../infrastructure/projects.repository';
import { ProjectGithubTokenResolver } from '../github-activity/project-github-token.resolver';
import {
  describePipelineOwners,
  PipelineOwners,
  pipelineOwnersBypassAppId,
  type PipelineOwnersResult,
} from './pipeline-owners';

export interface BranchProtectionBranchResult {
  name: string;
  status: GithubBranchProtectionStatus;
  error?: string;
}

export interface RepositoryProtectionResult {
  repoFullName: string;
  branches: BranchProtectionBranchResult[];
  pipelineOwners?: PipelineOwnersResult;
}

export interface BulkBranchProtectionResponse {
  results: RepositoryProtectionResult[];
  totals: Record<GithubBranchProtectionStatus, number>;
}

const BULK_CONCURRENCY = 4;

@Injectable()
export class ProjectBranchProtectionService {
  private readonly logger = new Logger(ProjectBranchProtectionService.name);

  constructor(
    private readonly projectsRepository: ProjectsRepository,
    @Inject(GITHUB_PROJECT_PORT)
    private readonly githubService: GithubBranchesPort & GithubGovernancePort,
    private readonly tokens: ProjectGithubTokenResolver,
    private readonly auditEventPublisher: AuditEventPublisher,
    private readonly configService: ConfigService,
  ) {}

  async applyToProject(
    projectId: string,
    userId: string,
    oauthToken: string | null,
  ): Promise<RepositoryProtectionResult> {
    const project = await this.projectsRepository.findByIdAndUser(
      projectId,
      userId,
    );
    if (!project) {
      throw new NotFoundException('Project not found');
    }
    await this.assertAdmin(userId);
    assertPipelineSetUp(project);

    const token = await this.tokens.installationFirst(
      project.repo_full_name,
      userId,
      oauthToken,
    );
    if (!token) {
      throw new UnauthorizedException(
        'No usable GitHub token found. Link the GitHub App installation or sign in again.',
      );
    }
    const result = await this.protectRepository(token, project.repo_full_name);
    await this.recordEvent(userId, project, result);
    return result;
  }

  async applyToAll(
    userId: string,
    oauthToken: string | null,
  ): Promise<BulkBranchProtectionResponse> {
    await this.assertAdmin(userId);

    const rows = await this.projectsRepository.listVisibleProvisioned(userId);
    const seen = new Set<string>();
    const targets = rows.filter((row) => {
      const key = row.repo_full_name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const results: RepositoryProtectionResult[] = [];
    for (let i = 0; i < targets.length; i += BULK_CONCURRENCY) {
      const chunk = targets.slice(i, i + BULK_CONCURRENCY);
      const done = await Promise.all(
        chunk.map(async (row) => {
          const token = await this.tokens.installationFirst(
            row.repo_full_name,
            userId,
            oauthToken,
          );
          const result: RepositoryProtectionResult = token
            ? await this.protectRepository(token, row.repo_full_name)
            : {
                repoFullName: row.repo_full_name,
                branches: PROTECTED_BRANCHES.map((name) => ({
                  name,
                  status: 'failed' as const,
                  error: 'No usable GitHub token for this repository',
                })),
              };
          await this.recordEvent(userId, row, result);
          return result;
        }),
      );
      results.push(...done);
    }

    const totals: Record<GithubBranchProtectionStatus, number> = {
      applied: 0,
      unchanged: 0,
      missing: 0,
      failed: 0,
    };
    for (const result of results) {
      for (const branch of result.branches) totals[branch.status] += 1;
    }
    return { results, totals };
  }

  private async protectRepository(
    token: string,
    repoFullName: string,
  ): Promise<RepositoryProtectionResult> {
    const [owner = '', repo = ''] = repoFullName.split('/');
    const branches: BranchProtectionBranchResult[] = [];
    for (const name of PROTECTED_BRANCHES) {
      try {
        const outcome = await this.githubService.ensurePullRequestProtection(
          token,
          owner,
          repo,
          name,
        );
        branches.push({ name, ...outcome });
      } catch (error) {
        branches.push({
          name,
          status: 'failed',
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    let pipelineOwners: PipelineOwnersResult | undefined;
    try {
      const owners = new PipelineOwners(
        this.githubService,
        () => this.projectsRepository.listAdminGithubLogins(),
        pipelineOwnersBypassAppId(
          this.configService.get<AppConfig>('app')?.github?.appId,
        ),
      );
      const preparation = await owners.prepare({
        token,
        owner,
        repo,
        branches: PROTECTED_BRANCHES,
        writeCodeowners: false,
      });
      const ruleset = await owners.ruleset({
        token,
        owner,
        repo,
        branches: PROTECTED_BRANCHES,
        team: preparation.team,
      });
      pipelineOwners = { ...preparation, ruleset };
    } catch (error) {
      this.logger.warn(
        `Pipeline owners could not be applied on ${repoFullName}: ${String(error)}`,
      );
    }
    return {
      repoFullName,
      branches,
      ...(pipelineOwners && { pipelineOwners }),
    };
  }

  private async assertAdmin(userId: string): Promise<void> {
    const role = await this.projectsRepository.findAppRole(userId);
    if (role !== 'admin') {
      throw new ForbiddenException(
        'Only an admin can change branch protection.',
      );
    }
  }

  private async recordEvent(
    userId: string,
    project: { id: string; workspace_id?: string | null },
    result: RepositoryProtectionResult,
  ): Promise<void> {
    if (result.pipelineOwners) {
      const summary = describePipelineOwners(result.pipelineOwners);
      await this.auditEventPublisher.recordBestEffort({
        actorUserId: userId,
        workspaceId: project.workspace_id ?? null,
        projectId: project.id,
        eventCode: summary.failed
          ? 'project_pipeline_owners_failed'
          : 'project_pipeline_owners_applied',
        message: summary.message,
        metadata: {
          repoFullName: result.repoFullName,
          ...result.pipelineOwners,
        },
      });
    }
    const failed = result.branches.filter((b) => b.status === 'failed');
    const changed = result.branches.filter((b) => b.status === 'applied');
    if (failed.length === 0 && changed.length === 0) {
      return;
    }
    if (failed.length > 0) {
      this.logger.warn(
        `Branch protection failed on ${result.repoFullName}: ${failed
          .map((b) => `${b.name} (${b.error ?? 'unknown'})`)
          .join('; ')}`,
      );
    }
    await this.auditEventPublisher.recordBestEffort({
      actorUserId: userId,
      workspaceId: project.workspace_id ?? null,
      projectId: project.id,
      eventCode:
        failed.length > 0
          ? 'project_branch_protection_failed'
          : 'project_branch_protection_applied',
      message:
        failed.length > 0
          ? `Branch protection could not be applied to ${failed.map((b) => b.name).join(', ')}`
          : `Pull requests are now required on ${changed.map((b) => b.name).join(', ')}`,
      metadata: {
        repoFullName: result.repoFullName,
        branches: result.branches,
      },
    });
  }
}
