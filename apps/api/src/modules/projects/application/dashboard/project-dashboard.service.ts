import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';

import {
  DEPLOYMENT_CAPABILITY_RESOLVER,
  type CapabilityKey,
  type CapabilityResolverPort,
} from '#kernel/composition/index.js';
import {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
import {
  CI_TOKEN_STATUS_LOOKUP,
  type CiTokenStatusLookup,
  type ProjectTokenStatus,
} from '#kernel/ports/ci-project.port';
import type { DeploymentProjectReference } from '#kernel/ports/deployment-runtime.port';
import {
  DEPLOYMENT_DRIFT_QUERY,
  DEPLOYMENT_ENV_METADATA_QUERY,
  DEPLOYMENT_TARGETS_QUERY,
  type DeploymentDriftQuery,
  type DeploymentEnvMetadataQuery,
  type DeploymentTargetsQuery,
} from '#kernel/ports/deployment-runtime.port';
import {
  REPOSITORY_SYNC,
  type RepositorySyncPort,
} from '#kernel/ports/repository-sync.port';
import {
  PROJECT_LINK_PORT,
  type ProjectLinkPort,
} from '#kernel/ports/project-link.port';
import { ProjectDashboardSnapshotsRepository } from '../../infrastructure/project-dashboard-snapshots.repository';
import { ProjectsRepository } from '../../infrastructure/projects.repository';
import type {
  ProjectOverviewResponse,
  ProjectSyncSnapshotResponse,
  ProvisionedProjectsResponse,
} from '../lifecycle/projects.service.types';
import {
  WORKFLOW_HISTORY_QUERY,
  type WorkflowHistoryQuery,
} from '../workflows/index';
import {
  buildLocalSnapshotFindings,
  buildOverviewHealth,
  toCiAuthOverview,
  toProvisionedProject,
} from './project-overview.view';

@Injectable()
export class ProjectDashboardService {
  private readonly logger = new Logger(ProjectDashboardService.name);

  constructor(
    private readonly projectsRepository: ProjectsRepository,
    @Inject(CI_TOKEN_STATUS_LOOKUP)
    private readonly ciTokensRepository: CiTokenStatusLookup,
    @Inject(DEPLOYMENT_TARGETS_QUERY)
    private readonly deploymentTargetsRepository: DeploymentTargetsQuery,
    @Inject(DEPLOYMENT_ENV_METADATA_QUERY)
    private readonly envVarsRepository: DeploymentEnvMetadataQuery,
    @Inject(WORKFLOW_HISTORY_QUERY)
    private readonly workflowHistoryRepository: WorkflowHistoryQuery,
    private readonly dashboardSnapshotsRepository: ProjectDashboardSnapshotsRepository,
    @Inject(PROJECT_LINK_PORT)
    private readonly hierarchyProjectLinkService: ProjectLinkPort,
    private readonly auditEventPublisher: AuditEventPublisher,
    private readonly notificationEventPublisher: NotificationEventPublisher,
    @Inject(DEPLOYMENT_CAPABILITY_RESOLVER)
    private readonly capabilityResolver: CapabilityResolverPort,
    @Inject(REPOSITORY_SYNC)
    private readonly repositorySync: Pick<RepositorySyncPort, 'refreshProject'>,
    @Inject(DEPLOYMENT_DRIFT_QUERY)
    private readonly drift: Pick<DeploymentDriftQuery, 'listProblems'>,
  ) {}

  async listProjects(
    userId: string,
    limit = 25,
    workspaceId?: string | null,
  ): Promise<ProvisionedProjectsResponse> {
    const rows = await this.projectsRepository.listByUser(
      userId,
      limit,
      workspaceId,
    );
    const problems = await this.drift.listProblems(rows.map(({ id }) => id));
    return {
      items: rows.map((row) => {
        const healthProblems = problems.get(row.id);
        return {
          ...toProvisionedProject(row),
          ...(healthProblems ? { healthProblems } : {}),
        };
      }),
    };
  }

  async getProjectOverview(
    projectId: string,
    userId: string,
  ): Promise<ProjectOverviewResponse> {
    const visible = await this.projectsRepository.findByIdAndUser(
      projectId,
      userId,
    );
    if (!visible) {
      throw new NotFoundException('Project not found');
    }
    const repository = await this.repositorySync.refreshProject(projectId);
    const row =
      (await this.projectsRepository.findByIdAndUser(projectId, userId)) ??
      visible;

    const [
      ciToken,
      deploymentTargets,
      envMetadata,
      workflowHistory,
      latestSnapshot,
      hierarchyRepositoryId,
    ] = await Promise.all([
      this.loadCiTokenStatus(projectId),
      this.deploymentTargetsRepository.listDeploymentTargets(projectId),
      this.envVarsRepository.listEnvMetadata(projectId),
      this.workflowHistoryRepository.listForProjectIdentity({
        userId,
        serviceName: row.service_name,
        templateId: row.template_id,
        limit: 5,
      }),
      this.dashboardSnapshotsRepository.findLatestByProject(projectId),
      this.hierarchyProjectLinkService.getLinkedRepositoryId(projectId),
    ]);

    const project = toProvisionedProject(row);
    const workflowFiles = project.workflowFiles ?? [];
    const ciAuth = toCiAuthOverview(ciToken);
    const failedEnvCount = envMetadata.filter(
      (metadata) => metadata.status === 'failed',
    ).length;
    const capabilities = this.capabilityResolver.deployment();

    return {
      project: {
        ...project,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      },
      workflow: {
        path: row.workflow_path,
        files: workflowFiles,
        stageCount: workflowFiles.length,
        history: workflowHistory,
      },
      deploymentTargets: {
        items: deploymentTargets,
        count: deploymentTargets.length,
      },
      environment: {
        items: envMetadata,
        count: envMetadata.length,
        failedCount: failedEnvCount,
      },
      ciAuth,
      health: buildOverviewHealth({
        project,
        workflowFiles,
        ciAuth,
        deploymentTargets,
        envMetadata,
      }),
      syncSnapshot: {
        enabled: capabilities.has('projects.sync-snapshots'),
        mode: 'local_snapshot',
        latest: latestSnapshot,
      },
      capabilities: {
        envProvisioning: true,
        workflowSettings: capabilities.has(
          'projects.workflow-settings-preview',
        ),
        syncSnapshots: capabilities.has('projects.sync-snapshots'),
        ciRunTracking: capabilities.has('pipelines.ci-run-tracking'),
        deploymentHistory: capabilities.has('runtime.deployment-history'),
        driftDetection: capabilities.has('runtime.drift-detection'),
      },
      hierarchyRepositoryId,
      repositoryArchived: repository?.archived ?? false,
    };
  }

  async syncProjectSnapshot(
    projectId: string,
    userId: string,
  ): Promise<ProjectSyncSnapshotResponse> {
    if (!this.capabilityEnabled('projects.sync-snapshots')) {
      throw new BadRequestException('Project sync snapshots are disabled');
    }

    const startedAt = new Date().toISOString();
    const overview = await this.getProjectOverview(projectId, userId);
    const findings = buildLocalSnapshotFindings(overview);
    const completedAt = new Date().toISOString();
    const snapshot = await this.dashboardSnapshotsRepository.createSnapshot({
      projectId,
      status: overview.health.summary,
      summary: {
        mode: 'local_snapshot',
        projectId,
        healthSummary: overview.health.summary,
        workflowStageCount: overview.workflow.stageCount,
        deploymentTargetCount: overview.deploymentTargets.count,
        envVarCount: overview.environment.count,
        failedEnvVarCount: overview.environment.failedCount,
        ciTokenStatus: overview.ciAuth.status,
      },
      findings,
      startedAt,
      completedAt,
      createdBy: userId,
    });

    await this.recordProductEvent({
      userId,
      projectId,
      eventCode: 'project_snapshot_synced',
      title: 'Project snapshot synced',
      body: `Project snapshot completed with ${findings.length} finding${findings.length === 1 ? '' : 's'}.`,
      metadata: {
        snapshotId: snapshot.id,
        status: snapshot.status,
        findingCount: findings.length,
      },
    });

    return {
      snapshot,
      overview: {
        ...overview,
        syncSnapshot: {
          enabled: true,
          mode: 'local_snapshot',
          latest: snapshot,
        },
      },
    };
  }

  async getProjectReference(
    projectId: string,
    userId: string,
  ): Promise<DeploymentProjectReference> {
    const project = await this.projectsRepository.findByIdAndUser(
      projectId,
      userId,
    );
    if (!project) {
      throw new NotFoundException('Project not found');
    }

    return {
      projectId: project.id,
      userId,
      repoFullName: project.repo_full_name,
      repoUrl: project.repo_url,
      workflowPath: project.workflow_path,
      projectOptions: project.project_options,
    };
  }

  private async loadCiTokenStatus(
    projectId: string,
  ): Promise<ProjectTokenStatus | null> {
    return this.ciTokensRepository.findProjectTokenStatus(projectId);
  }

  private capabilityEnabled(key: CapabilityKey): boolean {
    return this.capabilityResolver.deployment().has(key);
  }

  private async recordProductEvent(input: {
    userId: string;
    projectId: string | null;
    eventCode: string;
    title: string;
    body: string;
    metadata: Record<string, unknown>;
  }): Promise<void> {
    await Promise.all([
      this.auditEventPublisher.recordBestEffort({
        actorUserId: input.userId,
        projectId: input.projectId,
        eventCode: input.eventCode,
        message: input.body,
        metadata: input.metadata,
      }),
      this.notificationEventPublisher.record({
        userId: input.userId,
        projectId: input.projectId,
        eventCode: input.eventCode,
        title: input.title,
        body: input.body,
      }),
    ]).then(() => undefined);
  }
}
