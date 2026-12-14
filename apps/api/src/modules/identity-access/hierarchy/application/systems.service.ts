import { Injectable } from '@nestjs/common';
import { badRequest } from '#kernel/http/coded-errors';
import { systemNotFound } from './hierarchy.errors';

import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import { DeliveryProjectsService } from './delivery-projects.service';
import { HierarchyAccessService } from './hierarchy-access.service';
import { HIERARCHY_EVENT_CODES } from '../domain/hierarchy.types';
import { RepositoriesService } from './repositories.service';
import type { RepositoryRecord } from '../infrastructure/repositories.repository';
import type { DeliveryProjectRecord } from '../infrastructure/delivery-projects.repository';
import {
  SystemsRepository,
  type SystemRecord,
} from '../infrastructure/systems.repository';
import type { CreateSystemDto } from '../api/dto/create-system.dto';
import type { CreateEmptyProjectDto } from '../api/dto/create-empty-project.dto';
import type { UpdateSystemDto } from '../api/dto/update-system.dto';

export interface CreateSystemResult extends SystemRecord {
  deliveryProjectId: string;
  repository: RepositoryRecord;
}

@Injectable()
export class SystemsService {
  constructor(
    private readonly systemsRepository: SystemsRepository,
    private readonly accessService: HierarchyAccessService,
    private readonly auditEventsService: AuditEventPublisher,
    private readonly deliveryProjectsService: DeliveryProjectsService,
    private readonly repositoriesService: RepositoriesService,
  ) {}

  async createSystem(
    groupId: string,
    userId: string,
    githubAccessToken: string | undefined,
    dto: CreateSystemDto,
  ): Promise<CreateSystemResult> {
    await this.accessService.assertCanCreateInGroup(groupId, userId);

    if (!githubAccessToken) {
      throw badRequest(
        'GITHUB_TOKEN_MISSING',
        'GitHub access token not found. Re-authenticate via GitHub OAuth.',
      );
    }

    const { system, deliveryProject } =
      await this.deliveryProjectsService.createWithSystem(groupId, userId, {
        name: dto.name,
        description: dto.description ?? null,
      });

    const repository = await this.repositoriesService.createBareRepository(
      deliveryProject.id,
      userId,
      githubAccessToken,
      { name: dto.name, visibility: 'private' },
    );

    return {
      ...system,
      deliveryProjectCount: 1,
      deliveryProjectId: deliveryProject.id,
      repository,
    };
  }

  async createEmptyProject(
    groupId: string,
    userId: string,
    dto: CreateEmptyProjectDto,
  ): Promise<DeliveryProjectRecord> {
    await this.accessService.assertCanCreateProjectInGroup(groupId, userId);

    const { deliveryProject } =
      await this.deliveryProjectsService.createWithSystem(groupId, userId, {
        name: dto.name,
        description: dto.description ?? null,
      });
    return deliveryProject;
  }

  async listSystems(groupId: string, userId: string): Promise<SystemRecord[]> {
    if (!(await this.accessService.isPlatformAdmin(userId))) {
      await this.accessService.assertGroupMembership(groupId, userId);
    }
    return this.systemsRepository.listByGroup(groupId);
  }

  async getSystem(systemId: string, userId: string): Promise<SystemRecord> {
    await this.accessService.assertSystemMembership(systemId, userId);
    const system = await this.systemsRepository.findById(systemId);
    if (!system) {
      throw systemNotFound();
    }
    return system;
  }

  async updateSystem(
    systemId: string,
    userId: string,
    dto: UpdateSystemDto,
  ): Promise<SystemRecord> {
    const { groupId } = await this.accessService.assertSystemManager(
      systemId,
      userId,
    );
    const system = await this.systemsRepository.update(systemId, dto);
    if (!system) {
      throw systemNotFound();
    }

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId: userId,
      eventCode: HIERARCHY_EVENT_CODES.systemUpdated,
      message: `System "${system.name}" updated`,
      metadata: { groupId, systemId },
    });

    return system;
  }

  async archiveSystem(systemId: string, userId: string): Promise<SystemRecord> {
    const { groupId } = await this.accessService.assertSystemManager(
      systemId,
      userId,
    );
    const system = await this.systemsRepository.archive(systemId);
    if (!system) {
      throw systemNotFound();
    }

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId: userId,
      eventCode: HIERARCHY_EVENT_CODES.systemArchived,
      message: `System "${system.name}" archived`,
      metadata: { groupId, systemId },
    });

    return system;
  }
}
