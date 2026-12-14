import { Module } from '@nestjs/common';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { DatabaseModule } from '#kernel/db/database.module';
import { EventsModule } from '#kernel/events/events.module';
import { CiModule } from '#modules/pipelines/ci/ci.module.js';
import { GithubModule } from '#modules/pipelines/github/github.module.js';
import { RuntimeModule } from '#modules/runtime/runtime.module.js';
import { DeliveryProjectIterationsController } from '../../api/project-iterations.controller';
import { QaAttachmentContentController } from '../../api/qa-attachment-content.controller';
import { DeliveryProjectQaAttachmentsController } from '../../api/qa-run-attachments.controller';
import {
  DeliveryProjectQaMyItemsController,
  DeliveryProjectQaRunsController,
} from '../../api/qa-project-runs.controller';
import {
  DeliveryProjectRequirementsController,
  RequirementsController,
  WorkspaceQaRequirementsController,
} from '../../api/qa-requirements.controller';
import {
  DeliveryProjectPromotionController,
  ProjectQaMyItemsController,
  ProjectQaPromotionController,
  ProjectQaReturnedItemsController,
  ProjectQaRunsController,
} from '../../api/qa-runs.controller';
import { QaProjectRunsRepository } from '../../infrastructure/qa-project-runs.repository';
import { QaRunAttachmentsRepository } from '../../infrastructure/qa-run-attachments.repository';
import { QaRunsRepository } from '../../infrastructure/qa-runs.repository';
import { QaTestCasesRepository } from '../../infrastructure/qa-test-cases.repository';
import { QaAttachmentStorageModule } from '../../qa-attachment-storage.module';
import { QaChecklistsModule } from '../qa-checklists/qa-checklists.module';
import { QaRequirementsService } from '../qa-checklists/qa-requirements.service';
import { QaTestCasesService } from '../qa-checklists/qa-test-cases.service';
import { QaAutomationDispatchService } from './qa-automation-dispatch.service';
import { QaAutomationService } from './qa-automation.service';
import { QaCommitResolutionService } from './qa-commit-resolution.service';
import { ProjectIterationStartService } from './project-iteration-start.service';
import { QaProjectRunsService } from './qa-project-runs.service';
import { QaRunAttachmentsService } from './qa-run-attachments.service';
import { QaProjectDeliveryService } from './qa-project-delivery.service';
import { QaPromotionService } from './qa-promotion.service';
import { QaReportService } from './qa-report.service';
import { QaRunsService } from './qa-runs.service';
import { QaHistoryController } from '../../api/qa-history.controller';
import { QaImportController } from '../../api/qa-import.controller';
import { ProjectTodosController } from '../../api/project-todos.controller';
import { SemanticCoverageController } from '../../api/semantic-coverage.controller';
import { QaSemanticCoverageService } from '../qa-checklists/qa-semantic-coverage.service';
import { ProjectTodosService } from '../qa-checklists/project-todos.service';
import { ProjectTodosRepository } from '../../infrastructure/project-todos.repository';
import { QaHistoryService } from '../qa-checklists/qa-history.service';
import { QaHistoryRepository } from '../../infrastructure/qa-history.repository';
import { QaUatHeadsService } from './qa-uat-heads.service';

@Module({
  imports: [
    DatabaseModule,
    EventsModule,
    QaAttachmentStorageModule,
    GithubModule,
    RuntimeModule,
    CiModule,
    QaChecklistsModule,
  ],
  controllers: [
    ProjectQaRunsController,
    ProjectQaReturnedItemsController,
    ProjectQaMyItemsController,
    ProjectQaPromotionController,
    DeliveryProjectPromotionController,
    DeliveryProjectIterationsController,
    DeliveryProjectQaRunsController,
    DeliveryProjectQaMyItemsController,
    DeliveryProjectQaAttachmentsController,
    QaAttachmentContentController,
    DeliveryProjectRequirementsController,
    RequirementsController,
    WorkspaceQaRequirementsController,
    QaHistoryController,
    QaImportController,
    ProjectTodosController,
    SemanticCoverageController,
  ],
  providers: [
    SessionAuthGuard,
    QaRunsRepository,
    QaProjectRunsRepository,
    QaRunAttachmentsRepository,
    QaTestCasesRepository,
    QaUatHeadsService,
    QaRequirementsService,
    QaHistoryService,
    QaHistoryRepository,
    ProjectTodosService,
    ProjectTodosRepository,
    QaSemanticCoverageService,
    QaTestCasesService,
    QaProjectRunsService,
    QaRunAttachmentsService,
    QaCommitResolutionService,
    QaAutomationService,
    QaAutomationDispatchService,
    QaRunsService,
    QaReportService,
    QaProjectDeliveryService,
    ProjectIterationStartService,
    QaPromotionService,
  ],
  exports: [
    QaRunsService,
    QaReportService,
    QaPromotionService,
    QaRequirementsService,
    QaProjectRunsService,
  ],
})
export class QaRunsModule {}
