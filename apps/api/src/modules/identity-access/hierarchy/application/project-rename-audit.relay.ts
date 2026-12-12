import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import { HIERARCHY_EVENT_CODES } from '../domain/hierarchy.types';
import { DeliveryProjectsRepository } from '../infrastructure/delivery-projects.repository';

@Injectable()
export class ProjectRenameAuditRelay implements OnApplicationBootstrap {
  private readonly logger = new Logger(ProjectRenameAuditRelay.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly deliveryProjectsRepository: DeliveryProjectsRepository,
    private readonly auditEventsService: AuditEventPublisher,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.databaseService.isEnabled()) return;
    this.relay().catch((error: unknown) => {
      this.logger.warn(
        `Project renames were not published to the Audit trail: ${String(error)}`,
      );
    });
  }

  async relay(): Promise<number> {
    const renames =
      await this.deliveryProjectsRepository.claimUnauditedRenames();
    for (const rename of renames) {
      const previousName = rename.previousName.trim();
      await this.auditEventsService.recordProjectEvent({
        workspaceId: rename.groupId,
        actorUserId: null,
        eventCode: HIERARCHY_EVENT_CODES.deliveryProjectUpdated,
        message: `Project "${previousName}" renamed to "${rename.name}": another Project in this team has the same name`,
        metadata: {
          groupId: rename.groupId,
          deliveryProjectId: rename.deliveryProjectId,
          previousName,
          name: rename.name,
          reason: rename.reason,
        },
      });
    }
    return renames.length;
  }
}
