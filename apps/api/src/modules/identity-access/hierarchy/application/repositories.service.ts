import type { RepositoryMoveOutcome } from '@alphaci/api-contracts';
import { Injectable } from '@nestjs/common';
import { badRequest, conflict } from '#kernel/http/coded-errors';
import {
  deliveryProjectNotFound,
  repositoryNotFound,
} from './hierarchy.errors';

import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import { DeliveryProjectsRepository } from '../infrastructure/delivery-projects.repository';
import { DeliveryProjectMembersService } from './delivery-project-members.service';
import { HierarchyAccessService } from './hierarchy-access.service';
import { HIERARCHY_EVENT_CODES } from '../domain/hierarchy.types';
import {
  RepositoriesRepository,
  type RepositoryRecord,
} from '../infrastructure/repositories.repository';

export interface MoveRepositoryResult extends RepositoryMoveOutcome {
  repository: RepositoryRecord;
}

@Injectable()
export class RepositoriesService {
  constructor(
    private readonly repositoriesRepository: RepositoriesRepository,
    private readonly deliveryProjectsRepository: DeliveryProjectsRepository,
    private readonly accessService: HierarchyAccessService,
    private readonly auditEventsService: AuditEventPublisher,
    private readonly membersService: DeliveryProjectMembersService,
  ) {}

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

    await this.auditEventsService.recordBestEffort({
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
}
