import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { SubscriptionGuard } from '#kernel/auth/subscription.guard';
import {
  DEPLOYMENT_DRIFT_QUERY,
  DEPLOYMENT_HISTORY_QUERY,
  type DeploymentDriftQuery,
  type DeploymentHistoryQuery,
} from '#kernel/ports/deployment-runtime.port';
import { CreateProjectDto } from './dto/create-project.dto';
import { SetupProjectDto } from './dto/setup-project.dto';
import { DisconnectProjectDto } from './dto/disconnect-project.dto';
import { ProjectCiRunsService } from '../application/ci-runs/project-ci-runs.service';
import type { ProjectAuditEventsOptions } from '../application/lifecycle/projects.service.types';
import { ProjectAuditService } from '../application/audit/project-audit.service';
import { ProjectDashboardService } from '../application/dashboard/project-dashboard.service';
import { ProjectDriftRepairApplicationService } from '../application/drift/project-drift-repair.service';
import { ProjectLifecycleService } from '../application/lifecycle/project-lifecycle.service';
import { ProjectPreviewsApplicationService } from '../application/dashboard/project-previews.service';
import { ProjectWorkflowsService } from '../application/workflows/project-workflows.service';
import { QueryString } from '#kernel/http/query-string.decorator';
import { parseAuditCursor } from '#kernel/rules/audit-cursor.rules';
import { ListProjectAuditDto } from './dto/list-project-audit.dto';
import { RepairDriftFindingDto } from './dto/repair-drift-finding.dto';
import { WorkflowSettingsPreviewDto } from './dto/workflow-settings-preview.dto';

@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projectCiRunsService: ProjectCiRunsService,
    @Inject(DEPLOYMENT_HISTORY_QUERY)
    private readonly deploymentHistoryQuery: DeploymentHistoryQuery,
    @Inject(DEPLOYMENT_DRIFT_QUERY)
    private readonly deploymentDriftQuery: DeploymentDriftQuery,
    private readonly projectLifecycleService: ProjectLifecycleService,
    private readonly projectDashboardService: ProjectDashboardService,
    private readonly projectWorkflowsService: ProjectWorkflowsService,
    private readonly projectPreviewsApplicationService: ProjectPreviewsApplicationService,
    private readonly projectDriftRepairApplicationService: ProjectDriftRepairApplicationService,
    private readonly projectAuditService: ProjectAuditService,
  ) {}

  @Post()
  @UseGuards(SessionAuthGuard, SubscriptionGuard)
  async createProject(@Req() req: Request, @Body() body: CreateProjectDto) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    const userLogin = req.session.user?.login;
    if (!userLogin) {
      throw new UnauthorizedException(
        'GitHub login not found in session. Re-authenticate.',
      );
    }

    const accessToken = req.session.githubAccessToken ?? null;
    return this.projectLifecycleService.createProject(
      userId,
      userLogin,
      accessToken,
      body,
    );
  }

  @Post('setup')
  @UseGuards(SessionAuthGuard, SubscriptionGuard)
  async setupProject(@Req() req: Request, @Body() body: SetupProjectDto) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    return this.projectLifecycleService.setupProject(
      userId,
      req.session.githubAccessToken ?? null,
      body,
    );
  }

  @Get()
  @UseGuards(SessionAuthGuard)
  async listProjects(
    @Req() req: Request,
    @QueryString('limit') limit?: string,
    @QueryString('workspaceId') workspaceId?: string,
  ) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    const parsedLimit = Number.parseInt(limit ?? '25', 10);
    const safeLimit = Number.isFinite(parsedLimit) ? parsedLimit : 25;

    return this.projectDashboardService.listProjects(
      userId,
      safeLimit,
      workspaceId?.trim() || null,
    );
  }

  @Get(':id/overview')
  @UseGuards(SessionAuthGuard)
  async getProjectOverview(@Req() req: Request, @Param('id') id: string) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!id) {
      throw new NotFoundException('Project ID is required');
    }

    return this.projectDashboardService.getProjectOverview(id, userId);
  }

  @Post(':id/sync')
  @UseGuards(SessionAuthGuard)
  async syncProjectSnapshot(@Req() req: Request, @Param('id') id: string) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!id) {
      throw new NotFoundException('Project ID is required');
    }

    return this.projectDashboardService.syncProjectSnapshot(id, userId);
  }

  @Get(':id/workflow-settings')
  @UseGuards(SessionAuthGuard)
  async getWorkflowSettings(@Req() req: Request, @Param('id') id: string) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!id) {
      throw new NotFoundException('Project ID is required');
    }

    return this.projectWorkflowsService.getWorkflowSettings(id, userId);
  }

  @Post(':id/workflow-settings/preview')
  @UseGuards(SessionAuthGuard)
  async previewWorkflowSettings(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: WorkflowSettingsPreviewDto,
  ) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!id) {
      throw new NotFoundException('Project ID is required');
    }

    return this.projectWorkflowsService.previewWorkflowSettings(
      id,
      userId,
      body,
    );
  }

  @Post(':id/workflow-settings/pr')
  @UseGuards(SessionAuthGuard)
  async createWorkflowUpdatePullRequest(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: WorkflowSettingsPreviewDto,
  ) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!id) {
      throw new NotFoundException('Project ID is required');
    }

    return this.projectWorkflowsService.createWorkflowUpdatePullRequest(
      id,
      userId,
      req.session.githubAccessToken ?? null,
      body,
    );
  }

  @Get(':id/ci-runs')
  @UseGuards(SessionAuthGuard)
  async listCiRuns(@Req() req: Request, @Param('id') id: string) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!id) {
      throw new NotFoundException('Project ID is required');
    }

    return this.projectCiRunsService.listRuns(id, userId);
  }

  @Get(':id/ci-runs/:runId')
  @UseGuards(SessionAuthGuard)
  async getCiRun(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('runId') runId: string,
  ) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    return this.projectCiRunsService.getRun(id, runId, userId);
  }

  @Post(':id/ci-runs/:runId/rerun')
  @UseGuards(SessionAuthGuard)
  async rerunCiRun(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('runId') runId: string,
  ) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    return this.projectCiRunsService.rerun(id, runId, userId);
  }

  @Get(':id/deployments')
  @UseGuards(SessionAuthGuard)
  async listDeployments(@Req() req: Request, @Param('id') id: string) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!id) {
      throw new NotFoundException('Project ID is required');
    }

    const project = await this.projectDashboardService.getProjectReference(
      id,
      userId,
    );
    return this.deploymentHistoryQuery.listDeployments(project);
  }

  @Get(':id/previews')
  @UseGuards(SessionAuthGuard)
  async listPreviews(@Req() req: Request, @Param('id') id: string) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!id) {
      throw new NotFoundException('Project ID is required');
    }

    const project = await this.projectDashboardService.getProjectReference(
      id,
      userId,
    );
    return this.projectPreviewsApplicationService.listPreviews(project);
  }

  @Get(':id/drift')
  @UseGuards(SessionAuthGuard)
  async listDriftFindings(@Req() req: Request, @Param('id') id: string) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!id) {
      throw new NotFoundException('Project ID is required');
    }

    const project = await this.projectDashboardService.getProjectReference(
      id,
      userId,
    );
    return this.deploymentDriftQuery.listFindings(project);
  }

  @Post(':id/drift/run')
  @UseGuards(SessionAuthGuard)
  async runDriftDetection(@Req() req: Request, @Param('id') id: string) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!id) {
      throw new NotFoundException('Project ID is required');
    }

    const project = await this.projectDashboardService.getProjectReference(
      id,
      userId,
    );
    return this.deploymentDriftQuery.runDetection(project, {
      githubAccessToken: req.session.githubAccessToken ?? null,
    });
  }

  @Post(':id/drift/:findingId/repair')
  @UseGuards(SessionAuthGuard)
  async repairDriftFinding(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('findingId') findingId: string,
    @Body() body: RepairDriftFindingDto,
  ) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!id || !findingId) {
      throw new NotFoundException('Project ID and finding ID are required');
    }

    return this.projectDriftRepairApplicationService.repair(
      id,
      findingId,
      userId,
      body.action ?? 'mark_ignored',
      req.session.githubAccessToken ?? null,
    );
  }

  @Get(':id/audit')
  @UseGuards(SessionAuthGuard)
  async listProjectAuditEvents(
    @Req() req: Request,
    @Param('id') id: string,
    @Query() query: ListProjectAuditDto,
  ) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!id) {
      throw new NotFoundException('Project ID is required');
    }

    const { limit, before, search, ...filters } = query;
    return this.projectAuditService.list(
      id,
      userId,
      {
        ...parseAuditPaging(limit, before),
        ...filters,
        ...(search?.trim() ? { search: search.trim() } : {}),
      },
      req.session.githubAccessToken ?? null,
    );
  }

  @Delete(':id')
  @UseGuards(SessionAuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async disconnectProject(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body?: DisconnectProjectDto,
  ) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (!id) {
      throw new NotFoundException('Project ID is required');
    }

    const accessToken = req.session.githubAccessToken ?? null;
    return this.projectLifecycleService.disconnectProject(
      id,
      userId,
      body,
      accessToken,
    );
  }

  @Post(':id/sonar/disable-automatic-analysis')
  @UseGuards(SessionAuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  async disableSonarAutomaticAnalysis(
    @Req() req: Request,
    @Param('id') id: string,
  ) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }
    if (!id) {
      throw new NotFoundException('Project ID is required');
    }
    return this.projectLifecycleService.disableSonarAutomaticAnalysis(
      id,
      userId,
    );
  }

  @Post('sync')
  @UseGuards(SessionAuthGuard)
  async syncProjects(@Req() req: Request) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    const accessToken = req.session.githubAccessToken;
    if (!accessToken) {
      throw new UnauthorizedException(
        'GitHub access token not found. Re-authenticate via GitHub OAuth.',
      );
    }

    return this.projectLifecycleService.syncProjects(userId, accessToken);
  }
}

const AUDIT_MAX_LIMIT = 100;

function parseAuditPaging(
  limit: string | undefined,
  before: string | undefined,
): ProjectAuditEventsOptions {
  const options: ProjectAuditEventsOptions = {};
  if (limit !== undefined && limit !== '') {
    const parsed = Number(limit);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw new BadRequestException('limit must be a positive integer');
    }
    options.limit = Math.min(parsed, AUDIT_MAX_LIMIT);
  }
  if (before !== undefined && before !== '') {
    if (parseAuditCursor(before) === null) {
      throw new BadRequestException(
        'before must be the next cursor of the previous page (an ISO-8601 timestamp, optionally followed by |<event id>)',
      );
    }
    options.before = before;
  }
  return options;
}
