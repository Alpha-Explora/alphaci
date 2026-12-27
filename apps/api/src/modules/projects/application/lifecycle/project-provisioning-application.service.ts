import {
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ImportRepositoriesResponse } from '@alphaci/api-contracts';
import {
  ONPREM_ASSIGNMENT,
  type OnpremAssignmentPort,
} from '#kernel/ports/onprem-assignment.port';

import {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
import {
  CI_PROJECT_PORT,
  type CiProjectPort,
} from '#kernel/ports/ci-project.port';
import {
  GITHUB_PROJECT_PORT,
  type GithubProjectPort,
  type GitHubInstallationRepository,
} from '#kernel/ports/github.port';
import {
  PROJECT_LINK_PORT,
  type ProjectLinkPort,
} from '#kernel/ports/project-link.port';
import {
  USAGE_QUOTA,
  type UsageQuotaPort,
} from '#kernel/ports/usage-quota.port';
import {
  WORKSPACES_PORT,
  type WorkspacesPort,
} from '#kernel/ports/workspaces.port';
import {
  DEPLOYMENT_PROVISIONING_FACADE,
  DEPLOYMENT_PROVISIONING_DEFAULTS,
  type DeploymentProvisioningFacade,
  type DeploymentProvisioningDefaultsPort,
} from '#kernel/ports/deployment-runtime.port';
import { CatalogService } from '../catalog/catalog.service';
import { ProjectProvisioningSupport } from './project-provisioning.support';
import { SingleRepositoryProjectProvisioner } from './single-repository-project.provisioner';
import { MicroservicesProjectProvisioner } from './microservices-project.provisioner';
import { MultiRepositoryProjectProvisioner } from './multi-repository-project.provisioner';
import { repoShapeOf } from '../../domain/repo-shape';
import type { CreateProjectDto } from '../../api/dto/create-project.dto';
import type { SetupProjectDto } from '../../api/dto/setup-project.dto';
import type {
  CreateProjectResponse,
  SetupProjectResponse,
} from './projects.service.types';
import {
  PROJECT_REQUIREMENTS_READINESS,
  type ProjectRequirementsReadinessPort,
} from '#kernel/ports/project-requirements-readiness.port';
import { ProjectsRepository } from '../../infrastructure/projects.repository';
import { refusedRepository } from '../repository-import/import-refusals';
import { WorkflowFragmentRegistry } from '#kernel/ports/workflow-fragment.port';
import { validateProjectEnvironmentDefinitions } from '../../domain/project-environment.policy';
import { environmentTargetsProblem } from '../../domain/environment-deployment-targets.policy';
import { assignmentConfigForSlot } from '../../domain/host-assignment-slots.policy';

export type * from './projects.service.types';

export interface ConnectRepositoriesInput {
  repositories: readonly GitHubInstallationRepository[];
  workspaceId: string | undefined;
  deliveryProjectId: string | undefined;
  projectName: string | undefined;
}

interface HostAssignmentRow {
  projectId: string;
  slot?: 'backend' | 'frontend';
}

@Injectable()
export class ProjectProvisioningApplicationService {
  private readonly support: ProjectProvisioningSupport;
  private readonly singleRepository: SingleRepositoryProjectProvisioner;
  private readonly microservices: MicroservicesProjectProvisioner;
  private readonly multiRepository: MultiRepositoryProjectProvisioner;

  constructor(
    @Inject(CatalogService)
    catalogService: CatalogService,
    @Inject(GITHUB_PROJECT_PORT)
    githubService: GithubProjectPort,
    @Inject(ProjectsRepository)
    projectsRepository: ProjectsRepository,
    @Inject(CI_PROJECT_PORT)
    ciService: CiProjectPort,
    @Inject(DEPLOYMENT_PROVISIONING_FACADE)
    projectDeploymentProvisioningService: DeploymentProvisioningFacade,
    configService: ConfigService,
    @Inject(USAGE_QUOTA)
    usageQuotaService: UsageQuotaPort,
    @Inject(WORKSPACES_PORT)
    workspacesService: WorkspacesPort,
    notificationEventPublisher: NotificationEventPublisher,
    auditEventPublisher: AuditEventPublisher,
    @Inject(PROJECT_LINK_PORT)
    hierarchyProjectLinkService: ProjectLinkPort,
    workflowFragmentRegistry: WorkflowFragmentRegistry,
    @Inject(DEPLOYMENT_PROVISIONING_DEFAULTS)
    deploymentProvisioningDefaults: DeploymentProvisioningDefaultsPort,
    @Inject(PROJECT_REQUIREMENTS_READINESS)
    requirementsReadiness: ProjectRequirementsReadinessPort,
    @Inject(ONPREM_ASSIGNMENT)
    private readonly onpremAssignment: OnpremAssignmentPort,
  ) {
    this.support = new ProjectProvisioningSupport({
      catalogService,
      githubService,
      projectsRepository,
      ciService,
      projectDeploymentProvisioningService,
      deploymentProvisioningDefaults,
      configService,
      usageQuotaService,
      workspacesService,
      notificationEventPublisher,
      auditEventPublisher,
      hierarchyProjectLinkService,
      workflowFragmentRegistry,
      requirementsReadiness,
    });
    this.singleRepository = new SingleRepositoryProjectProvisioner(
      this.support,
    );
    this.microservices = new MicroservicesProjectProvisioner(this.support);
    this.multiRepository = new MultiRepositoryProjectProvisioner(this.support);
  }

  async createProject(
    userId: string,
    userLogin: string,
    _accessToken: string | null,
    dto: CreateProjectDto,
  ): Promise<CreateProjectResponse> {
    if (dto.environments) {
      const violation = validateProjectEnvironmentDefinitions(dto.environments);
      if (violation) {
        throw new BadRequestException(
          'Invalid project environments: ' + violation.replaceAll('_', ' '),
        );
      }
      const shape = repoShapeOf(dto.repoShape);
      if (shape === 'microservices') {
        throw new BadRequestException(
          'Custom project environments are supported for single-repository projects and two-repository (multi-repo) projects. Create a microservices project without an environments list for now.',
        );
      }
      if (
        shape === 'multi' &&
        dto.deploymentProvisioning?.targets?.some(
          (target) => target.slot === 'standalone',
        )
      ) {
        throw new BadRequestException(
          'A two-repository project deploys a backend and a frontend; give each target the backend or frontend slot.',
        );
      }
    }
    const targetsProblem = environmentTargetsProblem(
      dto.environments,
      dto.deploymentProvisioning?.targets ?? [],
      (provider) =>
        this.support.workflowFragmentRegistry.deliveredByHost(provider),
    );
    if (targetsProblem) throw new BadRequestException(targetsProblem);
    if (
      dto.environments?.some((environment) => environment.hostAssignment) ||
      dto.deploymentProvisioning?.targets?.some(
        (target) => target.provider === 'onprem-compose',
      )
    ) {
      this.onpremAssignment.assertAvailable();
    }
    await this.support.assertWithinQuota(userId, 'projects', 1, null);
    const workspaceId =
      await this.support.workspaceGate.resolveWorkspaceIdForCreate(
        userId,
        dto.workspaceId,
        dto.deliveryProjectId,
        { requireFeatures: false },
      );

    await this.support.assertProjectNameAvailableForCreate({
      projectName: dto.projectName,
      deliveryProjectId: dto.deliveryProjectId,
      workspaceId,
    });

    if (dto.deliveryProjectId) {
      await this.support.assertDeliveryProjectAvailableForCreate({
        deliveryProjectId: dto.deliveryProjectId,
        workspaceId,
        userId,
      });
      await this.support.workspaceGate.assertProjectHasFeatures(
        userId,
        dto.deliveryProjectId,
      );
    }

    const {
      repositoryCreationToken,
      provisioningToken,
      provisioningOwnerLogin,
    } = await this.support.resolveRepositoryProvisioning(userId, dto);

    const repoShape = repoShapeOf(dto.repoShape);
    if (repoShape === 'microservices') {
      return this.microservices.createMicroservicesProject(
        userId,
        userLogin,
        repositoryCreationToken,
        provisioningToken,
        provisioningOwnerLogin,
        dto,
      );
    }

    if (repoShape === 'multi') {
      const created = await this.multiRepository.createMultiRepoProject(
        userId,
        userLogin,
        repositoryCreationToken,
        provisioningToken,
        provisioningOwnerLogin,
        dto,
      );
      if (!dto.environments) return created;
      return this.assignCreatedEnvironments(created, userId, dto.environments, [
        { projectId: created.id, slot: 'backend' },
        ...(created.secondaryProjectId
          ? [
              {
                projectId: created.secondaryProjectId,
                slot: 'frontend' as const,
              },
            ]
          : []),
      ]);
    }

    const created = await this.singleRepository.createStandaloneProject(
      userId,
      userLogin,
      repositoryCreationToken,
      provisioningToken,
      provisioningOwnerLogin,
      dto,
    );
    return this.assignCreatedEnvironments(created, userId, dto.environments, [
      { projectId: created.id },
    ]);
  }

  private async assignCreatedEnvironments(
    created: CreateProjectResponse,
    userId: string,
    definitions: CreateProjectDto['environments'],
    rows: ReadonlyArray<HostAssignmentRow>,
  ): Promise<CreateProjectResponse> {
    const selected = definitions?.filter(
      (environment) => environment.hostAssignment,
    );
    let hostAssignments: CreateProjectResponse['hostAssignments'];
    const errors: string[] = [];
    for (const row of rows) {
      const outcome = await this.assignRowEnvironments(row, userId, selected);
      if (outcome.hostAssignments)
        hostAssignments = [
          ...(hostAssignments ?? []),
          ...outcome.hostAssignments,
        ];
      if (outcome.hostAssignmentError) errors.push(outcome.hostAssignmentError);
    }
    return {
      ...created,
      ...(hostAssignments && { hostAssignments }),
      ...(errors.length > 0 && { hostAssignmentError: errors.join(' ') }),
    };
  }

  private async assignRowEnvironments(
    row: HostAssignmentRow,
    userId: string,
    selected: NonNullable<CreateProjectDto['environments']> | undefined,
  ): Promise<
    Pick<CreateProjectResponse, 'hostAssignments' | 'hostAssignmentError'>
  > {
    const label = row.slot
      ? (row.slot === 'backend' ? 'Backend' : 'Frontend') + ' repository: '
      : '';
    const owner = row.slot ? { projectId: row.projectId, slot: row.slot } : {};
    const environments = await this.support.projectsRepository
      .listProjectEnvironments(row.projectId)
      .catch(() => null);
    if (!environments && !selected?.length) return {};
    if (!environments)
      return {
        hostAssignmentError:
          label +
          'Project created. Host assignments could not be read. Open Hosting to assign the existing environments.',
      };
    const hostAssignments: NonNullable<
      CreateProjectResponse['hostAssignments']
    > = [];
    for (const environment of environments) {
      if (selected?.some((definition) => definition.slug === environment.slug))
        continue;
      const result = await this.onpremAssignment.ensureAutomaticAssignment(
        row.projectId,
        environment.id,
        userId,
      );
      if (result)
        hostAssignments.push({
          environmentId: environment.id,
          status: 'assigned',
          assignmentId: result.assignmentId,
          ...owner,
        });
    }
    for (const definition of selected ?? []) {
      const environment = environments.find(
        (item) => item.slug === definition.slug,
      );
      if (!environment)
        return {
          hostAssignments,
          hostAssignmentError:
            label +
            'Project created. An environment was unavailable for host assignment. Open Hosting to retry.',
        };
      const assignment = definition.hostAssignment!;
      try {
        const result = await this.onpremAssignment.assignProvisionedEnvironment(
          row.projectId,
          environment.id,
          userId,
          row.slot
            ? {
                ...assignment,
                config: assignmentConfigForSlot(assignment.config, row.slot),
              }
            : assignment,
        );
        hostAssignments.push({
          environmentId: environment.id,
          status: 'assigned',
          assignmentId: result.assignmentId,
          ...owner,
        });
      } catch (error) {
        hostAssignments.push({
          environmentId: environment.id,
          status: 'failed',
          message:
            label +
            (error instanceof HttpException
              ? `Project created. Host assignment failed: ${error.message}`
              : 'Project created. Assign or retry the host from this environment in Hosting.'),
          ...owner,
        });
      }
    }
    return hostAssignments.length ? { hostAssignments } : {};
  }

  async setupProject(
    userId: string,
    oauthAccessToken: string | null | undefined,
    dto: SetupProjectDto,
  ): Promise<SetupProjectResponse> {
    const workspaceId =
      await this.support.workspaceGate.resolveWorkspaceIdForCreate(
        userId,
        dto.workspaceId,
        dto.deliveryProjectId,
        { requireFeatures: false },
      );
    await this.support.assertProjectNameAvailableForCreate({
      projectName: dto.projectName,
      deliveryProjectId: dto.deliveryProjectId,
      workspaceId,
    });
    if (dto.deliveryProjectId) {
      await this.support.assertDeliveryProjectAvailableForCreate({
        deliveryProjectId: dto.deliveryProjectId,
        workspaceId,
        userId,
      });
      await this.support.workspaceGate.assertProjectHasFeatures(
        userId,
        dto.deliveryProjectId,
      );
    }

    return this.singleRepository.setupProject(userId, oauthAccessToken, dto);
  }

  async connectRepositories(
    userId: string,
    input: ConnectRepositoriesInput,
  ): Promise<ImportRepositoriesResponse> {
    const workspaceId =
      await this.support.workspaceGate.resolveWorkspaceIdForCreate(
        userId,
        input.workspaceId,
        input.deliveryProjectId,
        { requireFeatures: false },
      );
    await this.support.assertProjectNameAvailableForCreate({
      projectName: input.projectName,
      deliveryProjectId: input.deliveryProjectId,
      workspaceId,
    });
    if (input.deliveryProjectId) {
      await this.support.assertDeliveryProjectAvailableForCreate({
        deliveryProjectId: input.deliveryProjectId,
        workspaceId,
        userId,
      });
      await this.support.workspaceGate.assertProjectHasFeatures(
        userId,
        input.deliveryProjectId,
      );
    }

    let deliveryProjectId = input.deliveryProjectId ?? null;
    const items: ImportRepositoriesResponse['items'] = [];
    for (const repository of input.repositories) {
      const created = await this.connectRepository(
        {
          userId,
          workspaceId,
          repoFullName: repository.fullName,
          templateId: '',
          workflowPath: '',
          serviceName: repository.name,
          status: 'connected',
          repoUrl: repository.htmlUrl,
          visibility: repository.private ? 'private' : 'public',
        },
        {
          accessGrant: 'none',
          ...(deliveryProjectId
            ? { deliveryProjectId }
            : input.projectName
              ? { projectName: input.projectName }
              : {}),
        },
        items.length > 0,
      );
      deliveryProjectId ??= created?.deliveryProjectId ?? null;
      items.push(
        created
          ? {
              repoFullName: repository.fullName,
              projectId: created.row.id,
              code: null,
              error: null,
            }
          : refusedRepository(repository.fullName, 'REPOSITORY_NOT_ADDED'),
      );
    }
    return { deliveryProjectId, items };
  }

  private async connectRepository(
    row: Parameters<ProjectProvisioningSupport['createProjectRow']>[0],
    link: Parameters<ProjectProvisioningSupport['createProjectRow']>[1],
    othersAdded: boolean,
  ): Promise<Awaited<
    ReturnType<ProjectProvisioningSupport['createProjectRow']>
  > | null> {
    try {
      return await this.support.createProjectRow(row, link);
    } catch (error) {
      if (!othersAdded) throw error;
      return null;
    }
  }

  buildWorkflowYaml(
    templateId: string,
    serviceName: string,
    servicePath?: string,
    nodeVersion?: string,
    coverageThreshold?: number,
    customOutputFileName?: string,
    enhancements?: Array<
      | 'strictProductionApproval'
      | 'enableUatApproval'
      | 'disablePlaywright'
      | 'disableK6'
    >,
  ): Promise<{ generatedYaml: string; outputFileName: string }> {
    return this.support.buildWorkflowYaml(
      templateId,
      serviceName,
      servicePath,
      nodeVersion,
      coverageThreshold,
      customOutputFileName,
      enhancements,
    );
  }
}
