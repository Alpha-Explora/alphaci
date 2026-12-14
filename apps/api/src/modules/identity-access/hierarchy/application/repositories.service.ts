import type { RepositoryMoveOutcome } from '@alphaci/api-contracts';
import { Inject, Injectable } from '@nestjs/common';
import { badRequest, conflict } from '#kernel/http/coded-errors';
import {
  deliveryProjectNotFound,
  repositoryNotFound,
} from './hierarchy.errors';

import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import {
  DELIVERY_PROJECT_REPOSITORY_PROVISIONING,
  type DeliveryProjectRepositoryProvisioningPort,
} from '#kernel/ports/delivery-project-repository-provisioning.port';
import {
  GITHUB_PROJECT_PORT,
  type GithubRepositoriesPort,
} from '#kernel/ports/github.port';
import {
  PROJECT_LOOKUP,
  type ProjectLookupPort,
} from '#kernel/ports/project-lookup.port';
import {
  PROJECT_REQUIREMENTS_READINESS,
  type ProjectRequirementsReadinessPort,
} from '#kernel/ports/project-requirements-readiness.port';
import { assertProjectHasFeatureForRepositoryCreate } from '#kernel/rules/project-features.gate';
import { DeliveryProjectsRepository } from '../infrastructure/delivery-projects.repository';
import { DeliveryProjectMembersService } from './delivery-project-members.service';
import { HierarchyAccessService } from './hierarchy-access.service';
import { HIERARCHY_EVENT_CODES } from '../domain/hierarchy.types';
import {
  RepositoriesRepository,
  type RepositoryRecord,
} from '../infrastructure/repositories.repository';
import type { CreateRepositoryDto } from '../api/dto/create-repository.dto';
import {
  summarizeHosting,
  type CreateDeliveryProjectRepositoryDto,
  type RepositoryHostingSummary,
} from '../api/dto/create-delivery-project-repository.dto';
import type { UpdateRepositoryDto } from '../api/dto/update-repository.dto';

export interface MoveRepositoryResult extends RepositoryMoveOutcome {
  repository: RepositoryRecord;
}

export type CreatedRepositoryResult = RepositoryRecord & {
  provisioning: {
    projectId: string;
    repoFullName: string;
    repoUrl: string;
    workflowPath: string;
    branchesCreated: string[];
    hosting: RepositoryHostingSummary;
    deploymentProvisioning: Awaited<
      ReturnType<
        DeliveryProjectRepositoryProvisioningPort['provisionRepository']
      >
    >['deploymentProvisioning'];
  };
};

export interface RepositoryCreateSession {
  githubAccessToken: string | null;
  login: string | undefined;
}

@Injectable()
export class RepositoriesService {
  constructor(
    private readonly repositoriesRepository: RepositoriesRepository,
    private readonly deliveryProjectsRepository: DeliveryProjectsRepository,
    private readonly accessService: HierarchyAccessService,
    @Inject(GITHUB_PROJECT_PORT)
    private readonly githubService: GithubRepositoriesPort,
    @Inject(PROJECT_LOOKUP)
    private readonly projectLookup: ProjectLookupPort,
    private readonly auditEventsService: AuditEventPublisher,
    @Inject(PROJECT_REQUIREMENTS_READINESS)
    private readonly requirementsReadiness: ProjectRequirementsReadinessPort,
    @Inject(DELIVERY_PROJECT_REPOSITORY_PROVISIONING)
    private readonly repositoryProvisioning: DeliveryProjectRepositoryProvisioningPort,
    private readonly membersService: DeliveryProjectMembersService,
  ) {}

  async createBareRepository(
    deliveryProjectId: string,
    userId: string,
    githubAccessToken: string | undefined,
    dto: CreateRepositoryDto,
  ): Promise<RepositoryRecord> {
    const { groupId } =
      await this.accessService.assertCanCreateUnderDeliveryProject(
        deliveryProjectId,
        userId,
      );
    if (!(await this.accessService.isPlatformAdmin(userId))) {
      await assertProjectHasFeatureForRepositoryCreate(
        this.requirementsReadiness,
        await this.accessService.getAppRole(userId),
        deliveryProjectId,
      );
    }
    if (!githubAccessToken) {
      throw badRequest(
        'GITHUB_TOKEN_MISSING',
        'GitHub access token not found. Re-authenticate via GitHub OAuth.',
      );
    }

    const { repoUrl, ownerLogin, repoName } =
      await this.githubService.createRepo(githubAccessToken, {
        repoName: dto.name,
        private: true,
      });
    const repoFullName = `${ownerLogin}/${repoName}`;

    const provisionedProject =
      await this.projectLookup.createHierarchyManagedProject({
        userId,
        repoFullName,
        serviceName: repoName,
        repoUrl,
        workspaceId: groupId,
      });

    const repository = await this.repositoriesRepository.create({
      deliveryProjectId,
      groupId,
      name: dto.name,
      repoFullName,
      createdBy: userId,
      provisionedProjectId: provisionedProject.id,
    });

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId: userId,
      eventCode: HIERARCHY_EVENT_CODES.repositoryCreated,
      message: `Repository "${repository.name}" created`,
      projectId: provisionedProject.id,
      metadata: { groupId, deliveryProjectId, repositoryId: repository.id },
    });

    await this.membersService.grantForNewRepositoryBestEffort({
      repositoryId: repository.id,
      deliveryProjectId,
      creatorUserId: userId,
      assignedBy: userId,
    });

    return repository;
  }

  async createRepository(
    deliveryProjectId: string,
    userId: string,
    session: RepositoryCreateSession,
    dto: CreateDeliveryProjectRepositoryDto,
  ): Promise<CreatedRepositoryResult> {
    const { groupId } =
      await this.accessService.assertCanCreateUnderDeliveryProject(
        deliveryProjectId,
        userId,
      );
    if (!(await this.accessService.isPlatformAdmin(userId))) {
      await assertProjectHasFeatureForRepositoryCreate(
        this.requirementsReadiness,
        await this.accessService.getAppRole(userId),
        deliveryProjectId,
      );
    }
    if (!session.login) {
      throw badRequest(
        'GITHUB_LOGIN_MISSING',
        'GitHub login not found in session. Re-authenticate via GitHub OAuth.',
      );
    }

    const provisioned = await this.repositoryProvisioning.provisionRepository({
      userId,
      userLogin: session.login,
      githubAccessToken: session.githubAccessToken,
      workspaceId: groupId,
      deliveryProjectId,
      repoName: dto.name,
      visibility: dto.visibility ?? 'private',
      projectTypeId: dto.projectTypeId,
      serviceName: dto.serviceName ?? dto.name,
      repoShape:
        dto.repoShape === undefined || dto.repoShape === 'standalone'
          ? 'standalone'
          : 'monorepo',
      ...(dto.workflowRecipeId !== undefined && {
        workflowRecipeId: dto.workflowRecipeId,
      }),
      ...(dto.servicePath !== undefined && { servicePath: dto.servicePath }),
      ...(dto.nodeVersion !== undefined && { nodeVersion: dto.nodeVersion }),
      ...(dto.coverageThreshold !== undefined && {
        coverageThreshold: dto.coverageThreshold,
      }),
      ...(dto.tests !== undefined && { tests: dto.tests }),
      ...(dto.outputFileName !== undefined && {
        outputFileName: dto.outputFileName,
      }),
      ...(dto.deploymentProvisioning !== undefined && {
        deploymentProvisioning: dto.deploymentProvisioning,
      }),
    });

    let repository =
      await this.repositoriesRepository.findByProvisionedProjectId(
        provisioned.provisionedProjectId,
      );
    if (!repository) {
      repository = await this.repositoriesRepository.create({
        deliveryProjectId,
        groupId,
        name: dto.serviceName ?? dto.name,
        repoFullName: provisioned.repoFullName,
        createdBy: userId,
        provisionedProjectId: provisioned.provisionedProjectId,
      });
      await this.membersService.grantForNewRepositoryBestEffort({
        repositoryId: repository.id,
        deliveryProjectId,
        creatorUserId: userId,
        assignedBy: userId,
      });
    }

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId: userId,
      eventCode: HIERARCHY_EVENT_CODES.repositoryCreated,
      message: `Repository "${repository.name}" created`,
      projectId: provisioned.provisionedProjectId,
      metadata: { groupId, deliveryProjectId, repositoryId: repository.id },
    });

    return {
      ...repository,
      provisioning: {
        projectId: provisioned.provisionedProjectId,
        repoFullName: provisioned.repoFullName,
        repoUrl: provisioned.repoUrl,
        workflowPath: provisioned.workflowPath,
        branchesCreated: provisioned.branchesCreated,
        hosting: summarizeHosting(provisioned.deploymentProvisioning),
        deploymentProvisioning: provisioned.deploymentProvisioning,
      },
    };
  }

  async listRepositories(
    deliveryProjectId: string,
    userId: string,
  ): Promise<RepositoryRecord[]> {
    if (await this.accessService.isPlatformAdmin(userId)) {
      return this.repositoriesRepository.listByDeliveryProjectForManager(
        deliveryProjectId,
      );
    }

    const groupId =
      await this.deliveryProjectsRepository.findGroupIdForDeliveryProject(
        deliveryProjectId,
      );
    if (!groupId) {
      throw deliveryProjectNotFound();
    }
    const membership = await this.accessService.assertGroupMembership(
      groupId,
      userId,
    );

    if (membership.role === 'admin' || membership.role === 'delegated_lead') {
      return this.repositoriesRepository.listByDeliveryProjectForManager(
        deliveryProjectId,
      );
    }
    return this.repositoriesRepository.listByDeliveryProjectForAssignee(
      deliveryProjectId,
      userId,
    );
  }

  async getRepository(
    repositoryId: string,
    userId: string,
  ): Promise<RepositoryRecord> {
    const { repository } = await this.accessService.assertRepositoryVisible(
      repositoryId,
      userId,
    );
    return repository;
  }

  async updateRepository(
    repositoryId: string,
    userId: string,
    dto: UpdateRepositoryDto,
  ): Promise<RepositoryRecord> {
    const { groupId } =
      await this.accessService.assertRepositoryManagerOrPlatformAdmin(
        repositoryId,
        userId,
      );
    const repository = await this.repositoriesRepository.update(
      repositoryId,
      dto,
    );
    if (!repository) {
      throw repositoryNotFound();
    }
    if (typeof dto.name === 'string') {
      await this.auditEventsService.recordProjectEvent({
        workspaceId: groupId,
        actorUserId: userId,
        eventCode: HIERARCHY_EVENT_CODES.repositoryRenamed,
        message: `Repository renamed to "${repository.name}"`,
        projectId: repository.provisionedProjectId,
        metadata: { groupId, repositoryId },
      });
    }
    return repository;
  }

  async moveRepository(
    repositoryId: string,
    userId: string,
    targetDeliveryProjectId: string,
    confirmAccessChange = false,
  ): Promise<MoveRepositoryResult> {
    const { groupId } =
      await this.accessService.assertRepositoryManagerOrPlatformAdmin(
        repositoryId,
        userId,
      );
    const repository = await this.repositoriesRepository.findById(repositoryId);
    if (!repository) {
      throw repositoryNotFound();
    }
    if (repository.status === 'archived') {
      throw badRequest(
        'REPOSITORY_ARCHIVED',
        'Archived repositories cannot be moved.',
      );
    }

    const target = await this.deliveryProjectsRepository.findById(
      targetDeliveryProjectId,
    );
    if (!target || target.groupId !== groupId) {
      throw deliveryProjectNotFound();
    }
    if (target.status === 'archived') {
      throw badRequest(
        'PROJECT_ARCHIVED',
        'Repositories cannot be moved into an archived project.',
      );
    }

    const sourceDeliveryProjectId = repository.deliveryProjectId;
    if (sourceDeliveryProjectId === target.id) {
      return {
        repository,
        moved: false,
        sourceDeliveryProjectId,
        sourceDeliveryProjectEmpty: false,
      };
    }

    const losingAccess = await this.membersService.listAccessLostOnMove({
      repositoryId,
      createdBy: repository.createdBy,
      targetDeliveryProjectId: target.id,
    });
    if (losingAccess.length > 0 && !confirmAccessChange) {
      throw conflict(
        'MOVE_REVOKES_ACCESS',
        `Moving "${repository.name}" to "${target.name}" removes GitHub Write from ${String(losingAccess.length)} ${losingAccess.length === 1 ? 'person' : 'people'} who ${losingAccess.length === 1 ? 'is' : 'are'} not in that Project.`,
        {
          people: losingAccess.map(({ userId: id, login, name }) => ({
            userId: id,
            login,
            name,
          })),
        },
      );
    }

    let moved: RepositoryRecord | null;
    if (losingAccess.length > 0) {
      const done = await this.membersService.moveRepositoryRevokingAccess({
        repositoryId,
        fromDeliveryProjectId: sourceDeliveryProjectId,
        toDeliveryProjectId: target.id,
        revoke: losingAccess,
        actingUserId: userId,
      });
      moved = done
        ? await this.repositoriesRepository.findById(repositoryId)
        : null;
    } else {
      moved = await this.repositoriesRepository.moveToDeliveryProject(
        repositoryId,
        sourceDeliveryProjectId,
        target.id,
      );
    }
    if (!moved) {
      throw conflict(
        'REPOSITORY_MOVED_CONCURRENTLY',
        'This repository was moved by someone else. Refresh and try again.',
      );
    }

    const remaining =
      await this.repositoriesRepository.countActiveInDeliveryProject(
        sourceDeliveryProjectId,
      );

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId: userId,
      eventCode: HIERARCHY_EVENT_CODES.repositoryMoved,
      message: `Repository "${moved.name}" moved to project "${target.name}"`,
      ...(moved.provisionedProjectId
        ? { projectId: moved.provisionedProjectId }
        : {}),
      metadata: {
        groupId,
        repositoryId,
        fromDeliveryProjectId: sourceDeliveryProjectId,
        toDeliveryProjectId: target.id,
        accessRevokedUserIds: losingAccess.map((person) => person.userId),
      },
    });

    await this.membersService.grantForNewRepositoryBestEffort({
      repositoryId,
      deliveryProjectId: target.id,
      assignedBy: userId,
    });

    return {
      repository: moved,
      moved: true,
      sourceDeliveryProjectId,
      sourceDeliveryProjectEmpty: remaining === 0,
    };
  }

  async archiveRepository(
    repositoryId: string,
    userId: string,
  ): Promise<RepositoryRecord> {
    const { groupId } =
      await this.accessService.assertRepositoryManagerOrPlatformAdmin(
        repositoryId,
        userId,
      );
    const repository = await this.repositoriesRepository.archive(repositoryId);
    if (!repository) {
      throw repositoryNotFound();
    }

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId: userId,
      eventCode: HIERARCHY_EVENT_CODES.repositoryArchived,
      message: `Repository "${repository.name}" archived`,
      metadata: { groupId, repositoryId },
    });

    return repository;
  }
}
