import {
  Body,
  Controller,
  Get,
  HttpCode,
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
import { QaPromotionMergeDto } from '../application/qa-runs/dto/qa-promotion-merge.dto';
import { QaPromotionService } from '../application/qa-runs/qa-promotion.service';
import { actorContext } from './qa-request-context';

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
