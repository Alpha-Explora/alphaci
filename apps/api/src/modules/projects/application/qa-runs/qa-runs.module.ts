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
  DeliveryProjectMobileAppsController,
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
  ProjectQaPromotionController,
} from '../../api/qa-promotion.controller';
import { QaProjectRunsRepository } from '../../infrastructure/qa-project-runs.repository';
import { QaRunAttachmentsRepository } from '../../infrastructure/qa-run-attachments.repository';
import { QaRunsRepository } from '../../infrastructure/qa-runs.repository';
import { QaTestCasesRepository } from '../../infrastructure/qa-test-cases.repository';
import { QaAttachmentStorageModule } from '../../qa-attachment-storage.module';
import { QaChecklistsModule } from '../qa-checklists/qa-checklists.module';
import { QaRequirementsService } from '../qa-checklists/qa-requirements.service';
import { QaTestCasesService } from '../qa-checklists/qa-test-cases.service';
import { ReadyForQaNotifier } from '../qa-checklists/ready-for-qa.notifier';
import { NewStories } from '../qa-checklists/new-stories';
import { StoryCardEvents } from '../qa-checklists/story-card.events';
import { StoryCardPlanner } from '../qa-checklists/story-card.planner';
import { StoryImportService } from '../qa-checklists/story-import.service';
import { StoryUpdateService } from '../qa-checklists/story-update.service';
import { StoryImportRepository } from '../../infrastructure/story-import.repository';
import { QaAutomationDispatchService } from './qa-automation-dispatch.service';
import { QaAutomationService } from './qa-automation.service';
import { QaCommitResolutionService } from './qa-commit-resolution.service';
import { QaMobileAppsService } from './qa-mobile-apps.service';
import { ProjectIterationStartService } from './project-iteration-start.service';
import { QaProjectRunsService } from './qa-project-runs.service';
import { QaRunAttachmentsService } from './qa-run-attachments.service';
import { QaProjectDeliveryService } from './qa-project-delivery.service';
import { QaPromotionService } from './qa-promotion.service';
import { RepositoryRunsFilingService } from './repository-runs-filing.service';
import { QaHistoryController } from '../../api/qa-history.controller';
import { QaImportController } from '../../api/qa-import.controller';
import { ProjectBoardController } from '../../api/project-board.controller';
import { StoryImagesController } from '../../api/story-images.controller';
import { StoryImagesRepository } from '../../infrastructure/story-images.repository';
import { StoryImagesService } from './story-images.service';
import { StoryCommentsController } from '../../api/story-comments.controller';
import { StoryCommentsRepository } from '../../infrastructure/story-comments.repository';
import { StoryAccess } from './story-access';
import { StoryCommentsService } from './story-comments.service';
import { StoryImageFiles } from './story-image-files';
import { ProjectTodosController } from '../../api/project-todos.controller';
import { SemanticCoverageController } from '../../api/semantic-coverage.controller';
import { QaSemanticCoverageService } from '../qa-checklists/qa-semantic-coverage.service';
import { ProjectBoardService } from '../qa-checklists/project-board.service';
import { ProjectBoardRepository } from '../../infrastructure/project-board.repository';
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
    ProjectQaPromotionController,
    DeliveryProjectPromotionController,
    DeliveryProjectIterationsController,
    DeliveryProjectMobileAppsController,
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
    ProjectBoardController,
    StoryImagesController,
    StoryCommentsController,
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
    ProjectBoardService,
    ProjectBoardRepository,
    ProjectTodosRepository,
    QaSemanticCoverageService,
    QaTestCasesService,
    ReadyForQaNotifier,
    NewStories,
    StoryCardEvents,
    StoryCardPlanner,
    StoryImportService,
    StoryImportRepository,
    StoryUpdateService,
    StoryImagesRepository,
    StoryImagesService,
    StoryAccess,
    StoryImageFiles,
    StoryCommentsRepository,
    StoryCommentsService,
    QaProjectRunsService,
    QaRunAttachmentsService,
    QaCommitResolutionService,
    QaMobileAppsService,
    QaAutomationService,
    QaAutomationDispatchService,
    QaProjectDeliveryService,
    ProjectIterationStartService,
    QaPromotionService,
    RepositoryRunsFilingService,
  ],
  exports: [QaPromotionService, QaRequirementsService, QaProjectRunsService],
})
export class QaRunsModule {}
