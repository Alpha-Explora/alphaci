import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  StreamableFile,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import {
  CapabilityGuard,
  RequiresCapability,
} from '#kernel/composition/index.js';
import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import {
  QaRunsService,
  type QaRunActorContext,
} from '../application/qa-runs/qa-runs.service';
import { RequestRetestDto } from '../application/qa-runs/dto/request-retest.dto';
import { QaPromotionMergeDto } from '../application/qa-runs/dto/qa-promotion-merge.dto';
import { QaPromotionService } from '../application/qa-runs/qa-promotion.service';
import { QaReportService } from '../application/qa-runs/qa-report.service';
import { buildQaReportFilename } from '../application/qa-runs/qa-report.filename';
import { renderQaReportMarkdown } from '../application/qa-runs/qa-report.markdown';
import {
  QA_REPORT_XLSX_CONTENT_TYPE,
  renderQaReportWorkbook,
} from '../application/qa-runs/qa-report.workbook';
import type { QaReportFormat } from '../application/qa-runs/qa-report.contracts';
import { QueryString } from '#kernel/http/query-string.decorator';

export function parseReportFormat(raw: string | undefined): QaReportFormat {
  if (raw === undefined || raw === 'json') {
    return 'json';
  }
  if (raw === 'md' || raw === 'markdown') {
    return 'md';
  }
  if (raw === 'xlsx' || raw === 'excel') {
    return 'xlsx';
  }
  throw new BadRequestException(
    `Unsupported report format "${raw}"; use "json", "md" or "xlsx".`,
  );
}

export function requireUserId(req: Request): string {
  const userId = req.session.user?.id ?? req.session.userId;
  if (!userId) {
    throw new UnauthorizedException('Authentication required');
  }
  return userId;
}

function requireUserLogin(req: Request): string {
  const login = req.session.user?.login;
  if (!login) {
    throw new UnauthorizedException('Authentication required');
  }
  return login;
}

export function actorContext(req: Request): QaRunActorContext {
  return {
    userId: requireUserId(req),
    userLogin: requireUserLogin(req),
    oauthToken: req.session.githubAccessToken ?? null,
  };
}

export function parseLimit(limit: string | undefined): number | undefined {
  if (limit === undefined) {
    return undefined;
  }
  const parsed = Number.parseInt(limit, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

@Controller('projects/:projectId/qa-runs')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class ProjectQaRunsController {
  constructor(
    private readonly qaRunsService: QaRunsService,
    private readonly qaReportService: QaReportService,
  ) {}

  @Get()
  list(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @QueryString('branch') branch?: string,
    @QueryString('checklistId') checklistId?: string,
    @QueryString('limit') limit?: string,
  ) {
    return this.qaRunsService.listForProject(projectId, requireUserId(req), {
      branch,
      checklistId,
      limit: parseLimit(limit),
    });
  }

  @Get('current')
  current(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @QueryString('branch') branch?: string,
    @QueryString('checklistId') checklistId?: string,
  ) {
    return this.qaRunsService.current(
      projectId,
      actorContext(req),
      branch ?? '',
      checklistId,
    );
  }

  @Post()
  create(@Req() req: Request, @Param('projectId') projectId: string) {
    return this.qaRunsService.create(projectId, actorContext(req));
  }

  @Get(':runId')
  getById(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('runId') runId: string,
  ) {
    return this.qaRunsService.getById(projectId, requireUserId(req), runId);
  }

  @Get(':runId/report')
  async report(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('runId') runId: string,
    @QueryString('format') formatParam?: string,
  ): Promise<StreamableFile> {
    const format = parseReportFormat(formatParam);
    const report = await this.qaReportService.build(
      projectId,
      requireUserId(req),
      runId,
    );
    const filename = buildQaReportFilename(report, format);
    const disposition = `attachment; filename="${filename}"`;

    if (format === 'md') {
      return new StreamableFile(
        Buffer.from(renderQaReportMarkdown(report), 'utf8'),
        { type: 'text/markdown; charset=utf-8', disposition },
      );
    }
    if (format === 'xlsx') {
      return new StreamableFile(await renderQaReportWorkbook(report), {
        type: QA_REPORT_XLSX_CONTENT_TYPE,
        disposition,
      });
    }
    return new StreamableFile(
      Buffer.from(JSON.stringify(report, null, 2), 'utf8'),
      { type: 'application/json; charset=utf-8', disposition },
    );
  }

  @Patch(':runId/items/:itemId')
  updateItem(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('runId') runId: string,
  ) {
    return this.qaRunsService.refuseWrite(projectId, actorContext(req), runId);
  }

  @Post(':runId/items/:itemId/request-retest')
  requestRetest(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('runId') runId: string,
    @Param('itemId') itemId: string,
    @Body() body: RequestRetestDto,
  ) {
    return this.qaRunsService.requestRetest(
      projectId,
      actorContext(req),
      runId,
      itemId,
      body,
    );
  }

  @Post(':runId/signoff')
  signoff(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('runId') runId: string,
  ) {
    return this.qaRunsService.refuseWrite(projectId, actorContext(req), runId);
  }

  @Post(':runId/reopen')
  reopen(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('runId') runId: string,
  ) {
    return this.qaRunsService.refuseWrite(projectId, actorContext(req), runId);
  }

  @Post(':runId/automation/dispatch')
  @HttpCode(202)
  dispatchAutomation(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('runId') runId: string,
  ) {
    return this.qaRunsService.refuseWrite(projectId, actorContext(req), runId);
  }
}

@Controller('projects/:projectId/qa-returned-items')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class ProjectQaReturnedItemsController {
  constructor(private readonly qaRunsService: QaRunsService) {}

  @Get()
  list(@Req() req: Request, @Param('projectId') projectId: string) {
    return this.qaRunsService.listReturnedItems(projectId, actorContext(req));
  }
}

@Controller('projects/:projectId/qa-my-items')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class ProjectQaMyItemsController {
  constructor(private readonly qaRunsService: QaRunsService) {}

  @Get()
  list(@Req() req: Request, @Param('projectId') projectId: string) {
    return this.qaRunsService.listMyItems(projectId, actorContext(req));
  }
}

@Controller('projects/:projectId/qa/promotion')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class ProjectQaPromotionController {
  constructor(private readonly qaPromotionService: QaPromotionService) {}

  @Get()
  status(@Req() req: Request, @Param('projectId') projectId: string) {
    return this.qaPromotionService.getStatus(projectId, actorContext(req));
  }

  @Post('merge')
  @RequiresCapability('projects.release-governance')
  @HttpCode(200)
  merge(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Body() body: QaPromotionMergeDto = {},
  ) {
    return this.qaPromotionService.merge(
      projectId,
      actorContext(req),
      body?.overrideReason,
    );
  }
}

@Controller('delivery-projects/:deliveryProjectId/promotion')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class DeliveryProjectPromotionController {
  constructor(private readonly qaPromotionService: QaPromotionService) {}

  @Post('merge-all')
  @RequiresCapability('projects.release-governance')
  @HttpCode(200)
  mergeAll(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Body() body: QaPromotionMergeDto = {},
  ) {
    return this.qaPromotionService.mergeAll(
      deliveryProjectId,
      actorContext(req),
      body?.overrideReason,
    );
  }
}
