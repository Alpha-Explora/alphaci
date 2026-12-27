import type { ProjectMembersResponse } from '@alphaci/api-contracts';
import { Inject, Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
import { badRequest } from '#kernel/http/coded-errors';
import { HIERARCHY_EVENT_CODES } from '../domain/hierarchy.types';
import {
  DeliveryProjectMembersRepository,
  type DeliveryProjectMemberRecord,
} from '../infrastructure/delivery-project-members.repository';
import {
  DeliveryProjectsRepository,
  type DeliveryProjectRecord,
} from '../infrastructure/delivery-projects.repository';
import { deliveryProjectNotFound } from './hierarchy.errors';
import { HierarchyAccessService } from './hierarchy-access.service';

@Injectable()
export class ProjectDevLeadService {
  constructor(
    private readonly members: DeliveryProjectMembersRepository,
    private readonly projects: DeliveryProjectsRepository,
    private readonly access: HierarchyAccessService,
    private readonly database: DatabaseService,
    private readonly audit: AuditEventPublisher,
    @Inject(NotificationEventPublisher)
    private readonly notifications: Pick<NotificationEventPublisher, 'record'>,
  ) {}

  async setDevLead(
    deliveryProjectId: string,
    actingUserId: string,
    userId: string | null,
  ): Promise<ProjectMembersResponse> {
    const { groupId } = await this.access.assertDeliveryProjectManager(
      deliveryProjectId,
      actingUserId,
    );
    const project = await this.openProject(deliveryProjectId);
    const { previous, current } = await this.database.withTransaction(
      async (client) => {
        const change = await this.members.setDevLeadWithClient(
          client,
          deliveryProjectId,
          userId,
        );
        if (userId && !change.current) {
          throw badRequest(
            'DEV_LEAD_NOT_A_PROJECT_DEVELOPER',
            'Only a Developer in this Project can be its dev lead.',
          );
        }
        return change;
      },
    );
    if (previous !== (current?.userId ?? null)) {
      await this.announce(project, groupId, actingUserId, previous, current);
    }
    return { items: await this.members.listActive(deliveryProjectId) };
  }

  private async openProject(
    deliveryProjectId: string,
  ): Promise<DeliveryProjectRecord> {
    const project = await this.projects.findById(deliveryProjectId);
    if (!project) throw deliveryProjectNotFound();
    if (project.status !== 'active') {
      throw badRequest(
        'PROJECT_ARCHIVED',
        `The Project "${project.name}" is archived. Restore it before changing its dev lead.`,
      );
    }
    return project;
  }

  private async announce(
    project: DeliveryProjectRecord,
    groupId: string,
    actingUserId: string,
    previousUserId: string | null,
    current: DeliveryProjectMemberRecord | null,
  ): Promise<void> {
    await this.audit.recordBestEffort({
      workspaceId: groupId,
      actorUserId: actingUserId,
      eventCode: HIERARCHY_EVENT_CODES.deliveryProjectDevLeadChanged,
      message: current
        ? `${current.login ? `@${current.login}` : 'A Developer'} is the dev lead of "${project.name}"`
        : `"${project.name}" has no dev lead`,
      metadata: {
        deliveryProjectId: project.id,
        targetUserId: current?.userId ?? null,
        previousUserId,
      },
    });
    if (!current || current.userId === actingUserId) return;
    await this.notifications.record({
      userId: current.userId,
      workspaceId: groupId,
      eventCode: HIERARCHY_EVENT_CODES.deliveryProjectDevLeadChanged,
      title: `You are the dev lead of ${project.name}`,
      body: 'Pull requests into dev and uat wait for your approval.',
    });
  }
}
