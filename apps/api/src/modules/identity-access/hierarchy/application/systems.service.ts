import { Injectable } from '@nestjs/common';
import { systemNotFound } from './hierarchy.errors';

import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import { DeliveryProjectsService } from './delivery-projects.service';
import { HierarchyAccessService } from './hierarchy-access.service';
import { HIERARCHY_EVENT_CODES } from '../domain/hierarchy.types';
import type { DeliveryProjectRecord } from '../infrastructure/delivery-projects.repository';
import {
  SystemsRepository,
  type SystemRecord,
} from '../infrastructure/systems.repository';
import type { CreateEmptyProjectDto } from '../api/dto/create-empty-project.dto';
import type { UpdateSystemDto } from '../api/dto/update-system.dto';

@Injectable()
export class SystemsService {
  constructor(
    private readonly systemsRepository: SystemsRepository,
    private readonly accessService: HierarchyAccessService,
    private readonly auditEventsService: AuditEventPublisher,
    private readonly deliveryProjectsService: DeliveryProjectsService,
  ) {}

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
