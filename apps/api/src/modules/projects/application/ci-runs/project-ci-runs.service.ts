import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type {
  ProjectCiRunsResponse,
  WorkflowStage,
} from '@alphaci/api-contracts';

import {
  DEPLOYMENT_CAPABILITY_RESOLVER,
  type CapabilityResolverPort,
} from '#kernel/composition/capability-resolver.port.js';
import type { AppConfig } from '#kernel/config/app.config';
import type { WorkflowFileMetadata } from '../workflows/index';
import { LocalCiRunsProvider } from './local-ci-runs.provider';
import type {
  CiRunsProjectContext,
  CiRunsWorkflowFile,
} from './project-ci-runs.types';
import {
  ProjectsRepository,
  type ProvisionedProjectRow,
} from '../../infrastructure/projects.repository';

export type { ProjectCiRunsResponse } from '@alphaci/api-contracts';

const WORKFLOW_STAGES: Record<WorkflowStage, true> = {
  access: true,
  quality: true,
  package: true,
  verify: true,
  guard: true,
  promote: true,
};

function isWorkflowStage(value: unknown): value is WorkflowStage {
  return typeof value === 'string' && Object.hasOwn(WORKFLOW_STAGES, value);
}

@Injectable()
export class ProjectCiRunsService {
  constructor(
    private readonly projectsRepository: ProjectsRepository,
    private readonly provider: LocalCiRunsProvider = new LocalCiRunsProvider(),
    private readonly configService: ConfigService,
    @Inject(DEPLOYMENT_CAPABILITY_RESOLVER)
    private readonly capabilityResolver: CapabilityResolverPort,
  ) {}

  async listRuns(
    projectId: string,
    userId: string,
  ): Promise<ProjectCiRunsResponse> {
    const context = await this.getProjectContext(projectId, userId);
    if (!this.enabled()) {
      return {
        enabled: false,
        mode: 'local_mock',
        liveGithubEnabled: this.liveGithubEnabled(),
        githubActionsUrl: this.githubActionsUrl(context.repoFullName),
        runs: [],
      };
    }

    return {
      enabled: true,
      mode: 'local_mock',
      liveGithubEnabled: this.liveGithubEnabled(),
      githubActionsUrl: this.githubActionsUrl(context.repoFullName),
      runs: await this.provider.listRuns(context),
    };
  }

  private async getProjectContext(
    projectId: string,
    userId: string,
  ): Promise<CiRunsProjectContext> {
    const row = await this.projectsRepository.findByIdAndUser(
      projectId,
      userId,
    );
    if (!row) {
      throw new NotFoundException('Project not found');
    }

    return {
      projectId,
      repoFullName: row.repo_full_name,
      workflowFiles: this.workflowFilesFromRow(row),
    };
  }

  private workflowFilesFromRow(
    row: Pick<ProvisionedProjectRow, 'workflow_path' | 'project_options'>,
  ): CiRunsWorkflowFile[] {
    const files = row.project_options?.['workflowFiles'];
    if (Array.isArray(files)) {
      return files
        .filter(
          (
            file,
          ): file is Pick<WorkflowFileMetadata, 'name' | 'path'> & {
            stage?: unknown;
          } => {
            return (
              typeof (file as { name?: unknown }).name === 'string' &&
              typeof (file as { path?: unknown }).path === 'string'
            );
          },
        )
        .map((file) => ({
          name: file.name,
          path: file.path,
          stage: isWorkflowStage(file.stage) ? file.stage : 'unknown',
        }));
    }

    return row.workflow_path
      ? [
          {
            name: 'ALPHACI Workflow',
            path: row.workflow_path,
            stage: 'unknown',
          },
        ]
      : [];
  }

  private enabled(): boolean {
    return this.capabilityResolver
      .deployment()
      .has('pipelines.ci-run-tracking');
  }

  private liveGithubEnabled(): boolean {
    const config = this.configService.getOrThrow<AppConfig>('app');
    return config.ciRunTracking.liveGithubEnabled;
  }

  private githubActionsUrl(repoFullName: string): string {
    return `https://github.com/${repoFullName}/actions`;
  }
}
