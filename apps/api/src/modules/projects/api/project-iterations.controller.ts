import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import {
  CapabilityGuard,
  RequiresCapability,
} from '#kernel/composition/index.js';
import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import type {
  ProjectIterationCurrent,
  ProjectIterationList,
  StartedIteration,
} from '../application/qa-checklists/project-iterations.contracts';
import { ProjectIterationsService } from '../application/qa-checklists/project-iterations.service';
import { StartIterationDto } from '../application/qa-runs/dto/start-iteration.dto';
import { ProjectIterationStartService } from '../application/qa-runs/project-iteration-start.service';
import { QaProjectDeliveryService } from '../application/qa-runs/qa-project-delivery.service';
import { actorContext, requireUserId } from './qa-runs.controller';

@Controller('delivery-projects/:deliveryProjectId/iterations')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class DeliveryProjectIterationsController {
  constructor(
    private readonly iterations: ProjectIterationsService,
    private readonly delivery: QaProjectDeliveryService,
    private readonly starter: ProjectIterationStartService,
  ) {}

  @Post()
  @RequiresCapability('projects.release-governance')
  start(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Body() body: StartIterationDto,
  ): Promise<StartedIteration> {
    return this.starter.start(deliveryProjectId, actorContext(req), body);
  }

  @Get()
  list(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
  ): Promise<ProjectIterationList> {
    return this.iterations.listForProject(
      deliveryProjectId,
      requireUserId(req),
    );
  }

  @Get('current')
  current(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
  ): Promise<ProjectIterationCurrent> {
    return this.delivery.current(deliveryProjectId, actorContext(req));
  }
}
