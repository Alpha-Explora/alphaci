import { Module } from '@nestjs/common';

import { PROJECT_REQUIREMENTS_READINESS } from '#kernel/ports/project-requirements-readiness.port';
import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { DatabaseModule } from '#kernel/db/database.module';
import { EventsModule } from '#kernel/events/events.module';
import { HierarchyProjectLinkModule } from '#modules/identity-access/hierarchy/project-link/hierarchy-project-link.module.js';
import { RuntimeModule } from '#modules/runtime/runtime.module.js';
import {
  ProjectQaChecklistsController,
  QaChecklistsController,
  WorkspaceQaChecklistsController,
} from '../../api/qa-checklists.controller';
import { ProjectIterationsRepository } from '../../infrastructure/project-iterations.repository';
import { QaChecklistsRepository } from '../../infrastructure/qa-checklists.repository';
import { QaRequirementsRepository } from '../../infrastructure/qa-requirements.repository';
import { ProjectsRepository } from '../../infrastructure/projects.repository';
import { ProjectIterationsService } from './project-iterations.service';
import { QaAccessService } from './qa-access.service';
import { QaChecklistsService } from './qa-checklists.service';
import { ProjectRequirementsReadinessAdapter } from './project-requirements-readiness.adapter';
import { QaProjectContextService } from './qa-project-context.service';

@Module({
  imports: [
    DatabaseModule,
    EventsModule,
    HierarchyProjectLinkModule,
    RuntimeModule,
  ],
  controllers: [
    WorkspaceQaChecklistsController,
    QaChecklistsController,
    ProjectQaChecklistsController,
  ],
  providers: [
    SessionAuthGuard,
    QaChecklistsRepository,
    QaRequirementsRepository,
    ProjectsRepository,
    QaAccessService,
    QaProjectContextService,
    ProjectIterationsRepository,
    ProjectIterationsService,
    QaChecklistsService,
    ProjectRequirementsReadinessAdapter,
    {
      provide: PROJECT_REQUIREMENTS_READINESS,
      useExisting: ProjectRequirementsReadinessAdapter,
    },
  ],
  exports: [
    ProjectsRepository,
    QaChecklistsService,
    QaAccessService,
    QaChecklistsRepository,
    QaRequirementsRepository,
    QaProjectContextService,
    ProjectIterationsService,
    ProjectRequirementsReadinessAdapter,
    PROJECT_REQUIREMENTS_READINESS,
  ],
})
export class QaChecklistsModule {}
