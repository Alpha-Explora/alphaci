import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import type {
  GenerateWorkflowResponse,
  WorkflowHistoryResponse,
} from '@alphaci/api-contracts';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { SubscriptionGuard } from '#kernel/auth/subscription.guard';
import { GenerateWorkflowDto } from '../application/workflows/dto/generate-workflow.dto';
import { WorkflowsService } from '../application/workflows/workflows.service';
import { QueryString } from '#kernel/http/query-string.decorator';

@Controller('workflows')
@UseGuards(SessionAuthGuard, SubscriptionGuard)
export class WorkflowsController {
  constructor(private readonly workflowsService: WorkflowsService) {}

  @Post('generate')
  async generate(
    @Req() req: Request,
    @Body() body: GenerateWorkflowDto,
  ): Promise<GenerateWorkflowResponse> {
    const user = req.session?.user;
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    return this.workflowsService.generate(user.id, body);
  }

  @Get('history')
  async history(
    @Req() req: Request,
    @QueryString('limit') limit?: string,
  ): Promise<WorkflowHistoryResponse> {
    const user = req.session?.user;
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    const parsedLimit = Number.parseInt(limit ?? '25', 10);
    const safeLimit = Number.isFinite(parsedLimit) ? parsedLimit : 25;

    return {
      items: await this.workflowsService.getHistory(user.id, safeLimit),
    };
  }
}
