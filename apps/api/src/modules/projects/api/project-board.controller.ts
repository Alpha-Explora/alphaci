import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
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
import {
  SaveBoardColumnsDto,
  UpdateBoardCardDto,
} from '../application/qa-checklists/dto/project-board.dto';
import { ProjectBoardService } from '../application/qa-checklists/project-board.service';
import { actorContext, requireUserId } from './qa-request-context';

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

  @Patch('cards/:itemId')
  updateCard(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Param('itemId') itemId: string,
    @Body() body: UpdateBoardCardDto,
  ) {
    const { userId, userLogin } = actorContext(req);
    return this.board.updateCard(
      deliveryProjectId,
      itemId,
      { userId, userLogin },
      body,
    );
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
