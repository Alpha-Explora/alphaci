import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { BrowserTestsService } from '../application/workspace/browser-tests.service';
import { ProjectWorkspaceService } from '../application/workspace/project-workspace.service';
import { CreatePullRequestDto } from './dto/create-pull-request.dto';
import { CreateBranchDto } from './dto/create-branch.dto';
import { MergePullRequestDto } from './dto/merge-pull-request.dto';
import { ReviewPullRequestDto } from './dto/review-pull-request.dto';
import { QueryString } from '#kernel/http/query-string.decorator';

@Controller('projects/:projectId/workspace')
@UseGuards(SessionAuthGuard)
export class ProjectWorkspaceController {
  constructor(
    private readonly workspaceService: ProjectWorkspaceService,
    private readonly browserTests: BrowserTestsService,
  ) {}

  @Get('branches')
  listBranches(@Req() req: Request, @Param('projectId') projectId: string) {
    return this.workspaceService.listBranches(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
    );
  }

  @Post('branches')
  createBranch(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Body() dto: CreateBranchDto,
  ) {
    return this.workspaceService.createBranch(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      dto.branchName.trim(),
    );
  }

  @Get('files')
  listFiles(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @QueryString('path') path = '',
    @QueryString('ref') ref?: string,
  ) {
    return this.workspaceService.listFiles(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      path,
      ref?.trim() ? ref.trim() : null,
    );
  }

  @Get('files/commits')
  listFileCommits(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @QueryString('path') path = '',
    @QueryString('ref') ref?: string,
  ) {
    return this.workspaceService.listFileCommits(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      path,
      ref?.trim() ? ref.trim() : null,
    );
  }

  @Get('runs')
  listRuns(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @QueryString('branch') branch?: string,
  ) {
    return this.workspaceService.listWorkflowRuns(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      branch?.trim() ? branch.trim() : null,
    );
  }

  @Get('runs/:runId/jobs')
  listRunJobs(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('runId') runId: string,
  ) {
    return this.workspaceService.getRunJobs(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      this.requireNumericId(runId, 'run'),
    );
  }

  @Get('runs/:runId/failure-log')
  getRunFailureLog(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('runId') runId: string,
  ) {
    return this.workspaceService.getRunFailureLog(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      this.requireNumericId(runId, 'run'),
    );
  }

  @Get('jobs/:jobId/logs')
  getJobLog(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('jobId') jobId: string,
  ) {
    return this.workspaceService.getJobLog(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      this.requireNumericId(jobId, 'job'),
    );
  }

  @Get('pull-requests')
  listPullRequests(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @QueryString('state') state?: string,
  ) {
    const allowed = ['open', 'closed', 'all'] as const;
    const normalized = allowed.find((value) => value === state) ?? 'all';

    return this.workspaceService.listPullRequests(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      normalized,
    );
  }

  @Get('compare')
  compareBranches(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @QueryString('base') base?: string,
    @QueryString('head') head?: string,
  ) {
    return this.workspaceService.compareBranches(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      this.requireBranch(base, 'base'),
      this.requireBranch(head, 'head'),
    );
  }

  @Post('pull-requests')
  createPullRequest(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Body() body: CreatePullRequestDto,
  ) {
    return this.workspaceService.createPullRequest(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      body,
    );
  }

  @Get('pull-requests/:number/files')
  getPullRequestFiles(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('number') pullNumber: string,
  ) {
    return this.workspaceService.getPullRequestFiles(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      this.requireNumericId(pullNumber, 'pull request'),
    );
  }

  @Get('pull-requests/:number')
  getPullRequestDetail(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('number') pullNumber: string,
  ) {
    return this.workspaceService.getPullRequestDetail(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      this.requireNumericId(pullNumber, 'pull request'),
      this.viewerLogin(req),
    );
  }

  @Post('pull-requests/:number/merge')
  mergePullRequest(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('number') pullNumber: string,
    @Body() body: MergePullRequestDto,
  ) {
    const method = body.method ?? 'merge';
    return this.workspaceService.mergePullRequest(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      this.requireNumericId(pullNumber, 'pull request'),
      method,
      body.overrideReason,
    );
  }

  @Post('pull-requests/:number/review')
  reviewPullRequest(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('number') pullNumber: string,
    @Body() body: ReviewPullRequestDto,
  ) {
    return this.workspaceService.reviewPullRequest(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
      this.requireNumericId(pullNumber, 'pull request'),
      body,
    );
  }

  @Get('browser-tests')
  getBrowserTestsStatus(
    @Req() req: Request,
    @Param('projectId') projectId: string,
  ) {
    return this.browserTests.getStatus(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
    );
  }

  @Post('browser-tests')
  addBrowserTests(@Req() req: Request, @Param('projectId') projectId: string) {
    return this.browserTests.addBrowserTests(
      projectId,
      this.requireUserId(req),
      this.oauthToken(req),
    );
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

  private viewerLogin(req: Request): string | null {
    return req.session.user?.login ?? null;
  }

  private requireBranch(value: string | undefined, what: string): string {
    const trimmed = value?.trim();
    if (!trimmed) {
      throw new BadRequestException(`A ${what} branch is required.`);
    }
    return trimmed;
  }

  private requireNumericId(value: string, what: string): number {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new BadRequestException(`Invalid ${what} id`);
    }
    return parsed;
  }
}
