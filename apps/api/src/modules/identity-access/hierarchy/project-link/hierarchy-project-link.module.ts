import { Module } from '@nestjs/common';

import { DatabaseModule } from '#kernel/db/database.module';
import { HierarchyModule } from '../hierarchy.module';
import { HierarchyProjectLinkRepository } from './infrastructure/hierarchy-project-link.repository';
import { HierarchyProjectLinkService } from './application/hierarchy-project-link.service';
import { DELIVERY_PROJECT_OVERVIEW_QUERY } from '#kernel/ports/delivery-project-overview.port';
import { PROJECT_LINK_PORT } from '#kernel/ports/project-link.port';

@Module({
  imports: [DatabaseModule, HierarchyModule],
  providers: [
    HierarchyProjectLinkRepository,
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
    DELIVERY_PROJECT_OVERVIEW_QUERY,
  ],
})
export class HierarchyProjectLinkModule {}
