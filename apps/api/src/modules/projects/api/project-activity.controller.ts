import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { ProjectBranchProtectionService } from '../application/branch-protection/project-branch-protection.service';
import { ProjectCommitsService } from '../application/github-activity/project-commits.service';
import { ProjectGithubActivityService } from '../application/github-activity/project-github-activity.service';
import { QueryString } from '#kernel/http/query-string.decorator';

@Controller()
@UseGuards(SessionAuthGuard)
export class ProjectActivityController {
  constructor(
    private readonly commitsService: ProjectCommitsService,
    private readonly activityService: ProjectGithubActivityService,
    private readonly branchProtectionService: ProjectBranchProtectionService,
  ) {}

  @Get('projects/:id/commits')
  listCommits(
    @Req() req: Request,
    @Param('id') id: string,
    @QueryString('branch') branch?: string,
    @QueryString('limit') limit?: string,
    @QueryString('before') before?: string,
  ) {
    return this.commitsService.listCommits(
      id,
      this.requireUserId(req),
      this.oauthToken(req),
      {
        ...(branch ? { branch } : {}),
        ...(limit === undefined || limit === ''
          ? {}
          : { limit: this.parseLimit(limit) }),
        ...(before ? { before } : {}),
      },
    );
  }

  @Post('projects/:id/audit/sync')
  @Throttle({ default: { ttl: 60_000, limit: 12 } })
  syncAudit(@Req() req: Request, @Param('id') id: string) {
    return this.activityService.syncProject(
      id,
      this.requireUserId(req),
      this.oauthToken(req),
    );
  }

  @Post('projects/:id/branch-protection')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  applyBranchProtection(@Req() req: Request, @Param('id') id: string) {
    return this.branchProtectionService.applyToProject(
      id,
      this.requireUserId(req),
      this.oauthToken(req),
    );
  }

  @Post('admin/branch-protection/apply')
  @Throttle({ default: { ttl: 60_000, limit: 2 } })
  applyBranchProtectionToAll(@Req() req: Request) {
    return this.branchProtectionService.applyToAll(
      this.requireUserId(req),
      this.oauthToken(req),
    );
  }

  private parseLimit(value: string): number {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw new BadRequestException('limit must be a positive integer');
    }
    return Math.min(parsed, 100);
  }

  private requireUserId(req: Request): string {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }
    return userId;
  }

  private oauthToken(req: Request): string | null {
    return req.session.githubAccessToken ?? null;
  }
}
