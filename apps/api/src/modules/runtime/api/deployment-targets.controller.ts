import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  MessageEvent,
  Param,
  Patch,
  Post,
  Put,
  Req,
  Sse,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { Observable, catchError, defer, map, of, switchMap } from 'rxjs';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { SubscriptionGuard } from '#kernel/auth/subscription.guard';
import { CapabilityGuard } from '#kernel/composition/capability.guard';
import { RequiresCapability } from '#kernel/composition/requires-capability.decorator';
import { CreateDeploymentTargetDto } from './dto/create-deployment-target.dto';
import { UpdateDeploymentTargetDto } from './dto/update-deployment-target.dto';
import type { DetachDeploymentTargetDto } from './dto/detach-deployment-target.dto';
import { DeploymentTargetsService } from '../application/deployment-targets.service';
import { parseDeploymentLogsQuery } from './deployment-logs-stream.util';
import { DeploymentLogsHubService } from '../application/deployment-logs-hub.service';
import { QueryString } from '#kernel/http/query-string.decorator';

@Controller('projects/:projectId/deployment-targets')
@RequiresCapability('runtime.env-provisioning')
@UseGuards(SessionAuthGuard, CapabilityGuard, SubscriptionGuard)
export class DeploymentTargetsController {
  constructor(
    private readonly service: DeploymentTargetsService,
    private readonly logsHub: DeploymentLogsHubService,
  ) {}

  @Get()
  list(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @QueryString('environmentId') environmentId?: string,
  ) {
    return this.service.listDeploymentTargets(
      projectId,
      req.session.user!.id,
      environmentId,
    );
  }

  @Post()
  create(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Body() body: CreateDeploymentTargetDto,
  ) {
    if (body.provider === 'onprem-compose') {
      throw new BadRequestException({
        code: 'ONPREM_TARGET_MANUAL_CREATE_RETIRED',
        message:
          'On-prem targets are created with the project. Assign an enrolled machine to the environment from its Hosting tab.',
      });
    }
    return this.service.createDeploymentTarget(
      projectId,
      req.session.user!.id,
      body,
      { githubAccessToken: req.session.githubAccessToken ?? null },
    );
  }

  @Get(':targetId/actions')
  actions(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('targetId') targetId: string,
  ) {
    return this.service.getDeploymentTargetActions(
      projectId,
      targetId,
      req.session.user!.id,
    );
  }

  @Post(':targetId/sync')
  sync(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('targetId') targetId: string,
  ) {
    return this.service.syncDeploymentTarget(
      projectId,
      targetId,
      req.session.user!.id,
    );
  }

  @Post(':targetId/reinstall-secrets')
  reinstallSecrets(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('targetId') targetId: string,
  ) {
    return this.service.reinstallDeploymentSecrets(
      projectId,
      targetId,
      req.session.user!.id,
      req.session.githubAccessToken ?? null,
    );
  }

  @Post(':targetId/rollback')
  rollback(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('targetId') targetId: string,
    @Body() body: { deployId?: unknown; reason?: unknown },
  ) {
    return this.service.rollbackDeploymentTarget(
      projectId,
      targetId,
      req.session.user!.id,
      body,
    );
  }

  @Post(':targetId/rollback/resume')
  resumeDeploys(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('targetId') targetId: string,
  ) {
    return this.service.resumeDeploymentTargetDeploys(
      projectId,
      targetId,
      req.session.user!.id,
    );
  }

  @Put(':targetId/environment')
  attachEnvironment(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('targetId') targetId: string,
    @Body() body: { environmentId?: unknown },
  ) {
    return this.service.attachEnvironment(
      projectId,
      targetId,
      req.session.user!.id,
      body?.environmentId,
    );
  }

  @Patch(':targetId')
  update(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('targetId') targetId: string,
    @Body() body: UpdateDeploymentTargetDto,
  ) {
    return this.service.updateDeploymentTargetMetadata(
      projectId,
      targetId,
      req.session.user!.id,
      body,
    );
  }

  @Get(':targetId/logs')
  logs(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('targetId') targetId: string,
    @QueryString('type') type?: string,
    @QueryString('startTime') startTime?: string,
    @QueryString('endTime') endTime?: string,
    @QueryString('direction') direction?: string,
    @QueryString('limit') limit?: string,
    @QueryString('level') level?: string,
    @QueryString('text') text?: string,
    @QueryString('instance') instance?: string,
  ) {
    return this.service.getDeploymentTargetLogs(
      projectId,
      targetId,
      req.session.user!.id,
      parseDeploymentLogsQuery({
        type,
        startTime,
        endTime,
        direction,
        limit,
        level,
        text,
        instance,
      }),
    );
  }

  @Sse(':targetId/logs/stream')
  logsStream(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('targetId') targetId: string,
    @QueryString('mode') mode?: string,
    @QueryString('type') type?: string,
    @QueryString('startTime') startTime?: string,
    @QueryString('endTime') endTime?: string,
    @QueryString('level') level?: string,
    @QueryString('text') text?: string,
    @QueryString('instance') instance?: string,
  ): Observable<MessageEvent> {
    const userId = req.session.user!.id;
    const filters = parseDeploymentLogsQuery({
      type,
      startTime,
      endTime,
      direction: undefined,
      limit: undefined,
      level,
      text,
      instance,
    });

    const reader$ = defer(() =>
      this.service.openLogsReader(projectId, targetId, userId),
    );

    if (mode === 'append') {
      return reader$.pipe(
        switchMap((reader) => this.logsHub.appendStream(reader, filters)),
        map((data) => ({ data })),
        catchError((error: unknown) =>
          of({
            data: {
              kind: 'status' as const,
              source: 'unavailable' as const,
              reason: error instanceof Error ? error.message : String(error),
            },
          } as MessageEvent),
        ),
      );
    }

    return reader$.pipe(
      switchMap((reader) => this.logsHub.legacyStream(reader, filters)),
      map((data) => ({ data })),
      catchError((error: unknown) =>
        of({
          data: {
            source: 'simulated' as const,
            reason: error instanceof Error ? error.message : String(error),
            logs: [],
          },
        }),
      ),
    );
  }

  @Delete(':targetId')
  detach(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('targetId') targetId: string,
    @Body() body?: DetachDeploymentTargetDto,
  ) {
    return this.service.detachDeploymentTarget(
      projectId,
      targetId,
      req.session.user!.id,
      body,
    );
  }
}
