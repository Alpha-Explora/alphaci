import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { unauthorized } from '#kernel/http/coded-errors';
import { QueryString } from '#kernel/http/query-string.decorator';
import { DevLeadReviewQueueService } from '../application/workspace/dev-lead-review-queue.service';

@Controller('pull-request-reviews')
@UseGuards(SessionAuthGuard)
export class PullRequestReviewsController {
  constructor(private readonly queue: DevLeadReviewQueueService) {}

  @Get('waiting')
  listWaiting(
    @Req() req: Request,
    @QueryString('workspaceId') workspaceId?: string,
  ) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw unauthorized('AUTHENTICATION_REQUIRED', 'Authentication required');
    }
    return this.queue.waitingFor(
      userId,
      workspaceId?.trim() ? workspaceId.trim() : null,
      req.session.githubAccessToken ?? null,
    );
  }
}
