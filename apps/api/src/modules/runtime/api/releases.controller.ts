import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';

import {
  CI_RUN_VALIDATION,
  type CiRunValidationPort,
} from '#kernel/ports/ci-project.port';
import {
  ReleasesService,
  type ReleaseView,
} from '../application/releases.service';
import {
  ReleaseRegistryService,
  type ReleaseRegistryView,
} from '../application/release-registry.service';
import type { EnvironmentDeploymentRecord } from '../infrastructure/repositories/release-registry.repository';
import { StartReleaseDto } from './dto/start-release.dto';
import {
  AttachManifestDto,
  CiReportDeploymentStatusDto,
  RegisterReleaseDto,
} from './dto/release-registry.dto';
import { QueryString } from '#kernel/http/query-string.decorator';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const bodyPipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

@Controller('ci')
export class ReleasesController {
  constructor(
    private readonly releasesService: ReleasesService,
    private readonly releaseRegistry: ReleaseRegistryService,
    @Inject(CI_RUN_VALIDATION)
    private readonly ciRunValidation: CiRunValidationPort,
  ) {}

  @Post('releases')
  @HttpCode(202)
  async startRelease(
    @Headers('authorization') authorization: string | undefined,
    @Body() raw: Record<string, unknown>,
  ): Promise<ReleaseView | ReleaseRegistryView> {
    if (raw && typeof raw === 'object' && 'sourceEnvironmentId' in raw) {
      const body = (await bodyPipe.transform(raw, {
        type: 'body',
        metatype: RegisterReleaseDto,
      })) as RegisterReleaseDto;
      const projectId = await this.authorize(authorization, body.repoFullName);
      return this.releaseRegistry.registerRelease({
        projectId,
        repoFullName: body.repoFullName,
        sourceEnvironmentId: body.sourceEnvironmentId,
        sourceBranch: body.sourceBranch,
        commitSha: body.commitSha,
        artifacts: body.artifacts,
        workflowRun: { ...body.workflowRun },
      });
    }

    const body = (await bodyPipe.transform(raw, {
      type: 'body',
      metatype: StartReleaseDto,
    })) as StartReleaseDto;
    const projectId = await this.authorize(authorization, body.repoFullName);

    return this.releasesService.startRelease({
      projectId,
      slot: body.slot,
      branch: body.branch,
      commitSha: body.commitSha,
      ...(body.artifact ? { artifact: body.artifact } : {}),
      ...(body.runUrl ? { runUrl: body.runUrl } : {}),
      ...(body.targetId ? { targetId: body.targetId } : {}),
      ...(body.environmentId ? { environmentId: body.environmentId } : {}),
    });
  }

  @Get('releases/:releaseId')
  async getRelease(
    @Headers('authorization') authorization: string | undefined,
    @Param('releaseId') releaseId: string,
    @QueryString('repo') repo: string | undefined,
  ): Promise<ReleaseView | ReleaseRegistryView> {
    const projectId = await this.authorize(authorization, repo);

    if (UUID.test(releaseId)) {
      return this.releaseRegistry.getRelease(projectId, releaseId);
    }
    return this.releasesService.getRelease({ projectId, releaseId });
  }

  @Put('releases/:releaseId/manifest')
  async attachManifest(
    @Headers('authorization') authorization: string | undefined,
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
    @Body() body: AttachManifestDto,
  ): Promise<ReleaseRegistryView> {
    const projectId = await this.authorize(authorization, body.repoFullName);
    return this.releaseRegistry.attachManifest(projectId, releaseId, {
      manifest: body.manifest,
      manifestSha256: body.manifestSha256,
      signature: { ...body.signature },
    });
  }

  @Post('releases/:releaseId/deployment-status')
  @HttpCode(200)
  async reportDeployment(
    @Headers('authorization') authorization: string | undefined,
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
    @Body() body: CiReportDeploymentStatusDto,
  ): Promise<EnvironmentDeploymentRecord> {
    const projectId = await this.authorize(authorization, body.repoFullName);
    return this.releaseRegistry.reportAutomaticDeployment(
      projectId,
      releaseId,
      body.status,
      body.detail ?? null,
    );
  }

  @Post('deployments/:deploymentId/status')
  @HttpCode(200)
  async reportPromotion(
    @Headers('authorization') authorization: string | undefined,
    @Param('deploymentId', ParseUUIDPipe) deploymentId: string,
    @Body() body: CiReportDeploymentStatusDto,
  ): Promise<EnvironmentDeploymentRecord> {
    const projectId = await this.authorize(authorization, body.repoFullName);
    return this.releaseRegistry.reportPromotionDeployment(
      projectId,
      deploymentId,
      body.status,
      body.detail ?? null,
    );
  }

  private async authorize(
    authorization: string | undefined,
    repoFullName: string | undefined,
  ): Promise<string> {
    const token = this.extractBearerToken(authorization);
    if (!repoFullName?.trim()) {
      throw new UnauthorizedException(
        'The repository is required to authorize a release',
      );
    }

    const result = await this.ciRunValidation.validateRun({
      token,
      repoFullName: repoFullName.trim(),
      stage: 'package',
    });

    return result.projectId;
  }

  private extractBearerToken(authorization: string | undefined): string {
    const [scheme, value] = (authorization ?? '').split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !value?.trim()) {
      throw new UnauthorizedException('A CI token is required');
    }

    return value.trim();
  }
}
