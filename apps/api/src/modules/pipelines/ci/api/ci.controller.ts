import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Query,
  Req,
  StreamableFile,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { CiService } from '../application/ci.service';
import { CiReportsService } from '../application/ci-reports.service';
import {
  buildCiRunReportFilename,
  renderCiRunReportMarkdown,
} from '../application/ci-run-report';
import { extractBearerToken } from './ci-bearer';
import { CiReportBodyDto } from './dto/ci-report-body.dto';
import { GetRunReportQueryDto } from './dto/get-run-report-query.dto';
import { GetRunsQueryDto } from './dto/get-runs-query.dto';
import { ValidateCiRunDto } from './dto/validate-ci-run.dto';

@Controller('ci')
export class CiController {
  constructor(
    private readonly ciService: CiService,
    private readonly ciReportsService: CiReportsService,
  ) {}

  @Post('validate')
  @HttpCode(200)
  async validate(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: ValidateCiRunDto,
  ) {
    const token = extractBearerToken(authorization);
    const input = {
      token,
      repoFullName: body.repo,
      stage: body.stage ?? 'access',
      ...(body.workflowRunId !== undefined && {
        workflowRunId: body.workflowRunId,
      }),
      ...(body.headSha !== undefined && { headSha: body.headSha }),
    };

    return this.ciService.validateRun(input);
  }

  @Post('report')
  @HttpCode(200)
  async ingestReport(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: CiReportBodyDto,
  ) {
    const token = extractBearerToken(authorization);
    const identity = await this.ciService.validateRun({
      token,
      repoFullName: body.repoFullName,
      stage: body.stage,
    });

    return this.ciReportsService.ingestReport(
      { ...body, repoFullName: identity.repoFullName },
      identity.projectId,
    );
  }

  @Get('runs')
  @UseGuards(SessionAuthGuard)
  async getRuns(@Req() req: Request, @Query() query: GetRunsQueryDto) {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    return this.ciReportsService.getRuns(
      userId,
      query.repoFullName,
      query.limit,
      query.offset,
      query.workspaceId,
    );
  }

  @Get('runs/report')
  @UseGuards(SessionAuthGuard)
  async getRunReport(
    @Req() req: Request,
    @Query() query: GetRunReportQueryDto,
  ): Promise<StreamableFile> {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    const report = await this.ciReportsService.getRunReport(
      userId,
      query.repoFullName,
      query.branch,
      query.commitSha,
    );
    const format =
      query.format === 'md' || query.format === 'markdown' ? 'md' : 'json';
    const disposition = `attachment; filename="${buildCiRunReportFilename(report, format)}"`;

    if (format === 'md') {
      return new StreamableFile(
        Buffer.from(renderCiRunReportMarkdown(report), 'utf8'),
        { type: 'text/markdown; charset=utf-8', disposition },
      );
    }
    return new StreamableFile(
      Buffer.from(JSON.stringify(report, null, 2), 'utf8'),
      { type: 'application/json; charset=utf-8', disposition },
    );
  }
}
