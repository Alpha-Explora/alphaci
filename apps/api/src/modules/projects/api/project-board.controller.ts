import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import {
  CapabilityGuard,
  RequiresCapability,
} from '#kernel/composition/index.js';
import { SaveBoardColumnsDto } from '../application/qa-checklists/dto/project-board.dto';
import { ProjectBoardService } from '../application/qa-checklists/project-board.service';
import { requireUserId } from './qa-request-context';

@Controller('delivery-projects/:deliveryProjectId/board')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class ProjectBoardController {
  constructor(private readonly board: ProjectBoardService) {}

  @Get()
  get(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
  ) {
    return this.board.get(deliveryProjectId, requireUserId(req));
  }

  @Put('columns')
  saveColumns(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Body() body: SaveBoardColumnsDto,
  ) {
    return this.board.saveColumns(deliveryProjectId, requireUserId(req), body);
  }
}
