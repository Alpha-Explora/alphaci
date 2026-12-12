import {
  Controller,
  Get,
  Param,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import {
  CapabilityGuard,
  RequiresCapability,
} from '#kernel/composition/index.js';
import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { QaChecklistsService } from '../application/qa-checklists/qa-checklists.service';
import { QueryString } from '#kernel/http/query-string.decorator';

function requireUserId(req: Request): string {
  const userId = req.session.user?.id ?? req.session.userId;
  if (!userId) {
    throw new UnauthorizedException('Authentication required');
  }
  return userId;
}

@Controller('workspaces/:workspaceId/qa-checklists')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class WorkspaceQaChecklistsController {
  constructor(private readonly qaChecklistsService: QaChecklistsService) {}

  @Get()
  list(
    @Req() req: Request,
    @Param('workspaceId') workspaceId: string,
    @QueryString('includeArchived') includeArchived?: string,
  ) {
    return this.qaChecklistsService.listForWorkspace(
      workspaceId,
      requireUserId(req),
      includeArchived === 'true',
    );
  }
}

@Controller('qa-checklists')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class QaChecklistsController {
  constructor(private readonly qaChecklistsService: QaChecklistsService) {}

  @Get(':id')
  getById(@Req() req: Request, @Param('id') id: string) {
    return this.qaChecklistsService.getById(id, requireUserId(req));
  }
}

@Controller('projects/:projectId/qa-checklists')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class ProjectQaChecklistsController {
  constructor(private readonly qaChecklistsService: QaChecklistsService) {}

  @Get()
  list(@Req() req: Request, @Param('projectId') projectId: string) {
    return this.qaChecklistsService.listForProject(
      projectId,
      requireUserId(req),
    );
  }
}
