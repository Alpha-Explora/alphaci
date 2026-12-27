import { Module } from '@nestjs/common';

import { DatabaseModule } from '#kernel/db/database.module';
import { HierarchyModule } from '../hierarchy.module';
import { HierarchyProjectLinkRepository } from './infrastructure/hierarchy-project-link.repository';
import { HierarchyProjectLinkService } from './application/hierarchy-project-link.service';
import { DELIVERY_PROJECT_OVERVIEW_QUERY } from '#kernel/ports/delivery-project-overview.port';
import { LINKED_REPOSITORIES } from '#kernel/ports/linked-repositories.port';
import { LinkedRepositoriesRepository } from './infrastructure/linked-repositories.repository';
import { PROJECT_DEV_LEADS } from '#kernel/ports/project-dev-lead.port';
import { ProjectDevLeadsRepository } from './infrastructure/project-dev-leads.repository';
import { PROJECT_LINK_PORT } from '#kernel/ports/project-link.port';

@Module({
  imports: [DatabaseModule, HierarchyModule],
  providers: [
    HierarchyProjectLinkRepository,
    LinkedRepositoriesRepository,
    { provide: LINKED_REPOSITORIES, useExisting: LinkedRepositoriesRepository },
    ProjectDevLeadsRepository,
    { provide: PROJECT_DEV_LEADS, useExisting: ProjectDevLeadsRepository },
    HierarchyProjectLinkService,
    { provide: PROJECT_LINK_PORT, useExisting: HierarchyProjectLinkService },
    {
      provide: DELIVERY_PROJECT_OVERVIEW_QUERY,
      useExisting: HierarchyProjectLinkService,
    },
  ],
  exports: [
    HierarchyProjectLinkService,
    PROJECT_LINK_PORT,
    LINKED_REPOSITORIES,
    PROJECT_DEV_LEADS,
    DELIVERY_PROJECT_OVERVIEW_QUERY,
  ],
})
export class HierarchyProjectLinkModule {}
