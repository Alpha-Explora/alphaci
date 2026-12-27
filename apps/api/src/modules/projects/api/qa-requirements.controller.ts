import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import {
  CapabilityGuard,
  RequiresCapability,
} from '#kernel/composition/index.js';
import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { CreateRequirementDto } from '../application/qa-checklists/dto/create-requirement.dto';
import { CreateRequirementsBatchDto } from '../application/qa-checklists/dto/create-requirements-batch.dto';
import { ImportStoriesDto } from '../application/qa-checklists/dto/import-stories.dto';
import { ImportTestCasesDto } from '../application/qa-checklists/dto/import-test-cases.dto';
import { CreateTestCaseDto } from '../application/qa-checklists/dto/create-test-case.dto';
import { CreateTestCategoryDto } from '../application/qa-checklists/dto/create-test-category.dto';
import { ReorderRequirementItemsDto } from '../application/qa-checklists/dto/reorder-requirement-items.dto';
import { RequirementItemDto } from '../application/qa-checklists/dto/requirement-item.dto';
import { SetProgressDto } from '../application/qa-checklists/dto/set-progress.dto';
import { SetItemScheduleDto } from '../application/qa-checklists/dto/set-item-schedule.dto';
import { UpdateRequirementDto } from '../application/qa-checklists/dto/update-requirement.dto';
import { UpdateStoryDto } from '../application/qa-checklists/dto/update-story.dto';
import { UpdateTestCaseDto } from '../application/qa-checklists/dto/update-test-case.dto';
import { UpdateTestCategoryDto } from '../application/qa-checklists/dto/update-test-category.dto';
import type { RequirementActorContext } from '../application/qa-checklists/qa-requirements.contracts';
import { QaRequirementsService } from '../application/qa-checklists/qa-requirements.service';
import { QaTestCasesService } from '../application/qa-checklists/qa-test-cases.service';
import { StoryImportService } from '../application/qa-checklists/story-import.service';
import { StoryUpdateService } from '../application/qa-checklists/story-update.service';
import { actorContext, requireUserId } from './qa-request-context';
import { QueryString } from '#kernel/http/query-string.decorator';

function storyActor(req: Request): RequirementActorContext {
  const { userId, userLogin } = actorContext(req);
  return { userId, userLogin };
}

@Controller('delivery-projects/:deliveryProjectId/requirements')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class DeliveryProjectRequirementsController {
  constructor(
    private readonly requirementsService: QaRequirementsService,
    private readonly storyImport: StoryImportService,
  ) {}

  @Get()
  list(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @QueryString('kind') kind?: string,
    @QueryString('includeArchived') includeArchived?: string,
  ) {
    return this.requirementsService.listForProject(
      deliveryProjectId,
      requireUserId(req),
      { kind, includeArchived: includeArchived === 'true' },
    );
  }

  @Post()
  create(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Body() body: CreateRequirementDto,
  ) {
    return this.requirementsService.create(
      deliveryProjectId,
      requireUserId(req),
      body,
    );
  }

  @Post('batch')
  createBatch(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Body() body: CreateRequirementsBatchDto,
  ) {
    return this.requirementsService.createBatch(
      deliveryProjectId,
      requireUserId(req),
      body,
    );
  }

  @Post('import')
  importStories(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Body() body: ImportStoriesDto,
  ) {
    return this.storyImport.importStories(
      deliveryProjectId,
      requireUserId(req),
      body,
    );
  }
}

@Controller('requirements')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class RequirementsController {
  constructor(
    private readonly requirementsService: QaRequirementsService,
    private readonly testCasesService: QaTestCasesService,
    private readonly stories: StoryUpdateService,
  ) {}

  @Post(':id/items/:itemId/test-cases/import')
  importCases(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: ImportTestCasesDto,
  ) {
    const actor = actorContext(req);
    return this.testCasesService.importCases(
      id,
      itemId,
      actor.userId,
      actor.userLogin,
      body,
    );
  }

  @Get(':id')
  getById(@Req() req: Request, @Param('id') id: string) {
    return this.requirementsService.getById(id, requireUserId(req));
  }

  @Patch(':id')
  update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: UpdateRequirementDto,
  ) {
    return this.requirementsService.update(id, requireUserId(req), body);
  }

  @Post(':id/archive')
  archive(@Req() req: Request, @Param('id') id: string) {
    return this.requirementsService.archive(id, requireUserId(req));
  }

  @Post(':id/items')
  addItem(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: RequirementItemDto,
  ) {
    return this.requirementsService.addItem(id, requireUserId(req), body);
  }

  @Put(':id/items/order')
  reorderItems(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: ReorderRequirementItemsDto,
  ) {
    return this.requirementsService.reorderItems(id, requireUserId(req), body);
  }

  @Patch(':id/items/:itemId')
  async updateItem(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: UpdateStoryDto,
  ) {
    const updated = await this.stories.update(
      id,
      itemId,
      storyActor(req),
      body,
    );
    return updated.item;
  }

  @Delete(':id/items/:itemId')
  @HttpCode(204)
  async deleteItem(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
  ): Promise<void> {
    await this.requirementsService.deleteItem(id, itemId, requireUserId(req));
  }

  @Patch(':id/items/:itemId/progress')
  setProgress(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: SetProgressDto,
  ) {
    return this.stories.update(id, itemId, storyActor(req), body);
  }

  @Patch(':id/items/:itemId/schedule')
  async setItemSchedule(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: SetItemScheduleDto,
  ) {
    const updated = await this.stories.update(
      id,
      itemId,
      storyActor(req),
      body,
    );
    return updated.item;
  }

  @Post(':id/items/:itemId/test-categories')
  createTestCategory(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: CreateTestCategoryDto,
  ) {
    return this.testCasesService.createCategory(
      id,
      itemId,
      requireUserId(req),
      body,
    );
  }

  @Patch(':id/items/:itemId/test-categories/:categoryId')
  updateTestCategory(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Param('categoryId') categoryId: string,
    @Body() body: UpdateTestCategoryDto,
  ) {
    return this.testCasesService.updateCategory(
      id,
      itemId,
      categoryId,
      requireUserId(req),
      body,
    );
  }

  @Delete(':id/items/:itemId/test-categories/:categoryId')
  deleteTestCategory(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Param('categoryId') categoryId: string,
  ) {
    return this.testCasesService.deleteCategory(
      id,
      itemId,
      categoryId,
      requireUserId(req),
    );
  }

  @Post(':id/items/:itemId/test-categories/:categoryId/test-cases')
  createTestCase(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Param('categoryId') categoryId: string,
    @Body() body: CreateTestCaseDto,
  ) {
    return this.testCasesService.createTestCase(
      id,
      itemId,
      categoryId,
      requireUserId(req),
      body,
    );
  }

  @Patch(':id/items/:itemId/test-cases/:testCaseId')
  updateTestCase(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Param('testCaseId') testCaseId: string,
    @Body() body: UpdateTestCaseDto,
  ) {
    return this.testCasesService.updateTestCase(
      id,
      itemId,
      testCaseId,
      requireUserId(req),
      body,
    );
  }

  @Delete(':id/items/:itemId/test-cases/:testCaseId')
  deleteTestCase(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Param('testCaseId') testCaseId: string,
  ) {
    return this.testCasesService.deleteTestCase(
      id,
      itemId,
      testCaseId,
      requireUserId(req),
    );
  }
}

@Controller('workspaces/:workspaceId/qa-requirements')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class WorkspaceQaRequirementsController {
  constructor(private readonly requirementsService: QaRequirementsService) {}

  @Get('overview')
  overview(
    @Req() req: Request,
    @Param('workspaceId') workspaceId: string,
    @QueryString('includeArchived') includeArchived?: string,
  ) {
    return this.requirementsService.overview(
      workspaceId,
      requireUserId(req),
      includeArchived === 'true',
    );
  }
}
