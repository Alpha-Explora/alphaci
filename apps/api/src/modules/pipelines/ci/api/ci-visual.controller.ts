import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';

import { CiService } from '../application/ci.service';
import {
  VisualRegressionService,
  type UploadedVisualFile,
} from '../application/visual-regression.service';
import { VISUAL_MAX_PNG_BYTES } from '../application/visual-regression.rules';
import { CiActiveTokenGuard, extractBearerToken } from './ci-bearer';
import {
  VisualBaselineFileQueryDto,
  VisualBaselinesQueryDto,
  VisualResultFileFieldsDto,
  VisualSummaryBodyDto,
} from './dto/visual.dto';

@Controller('ci')
export class CiVisualController {
  constructor(
    private readonly ciService: CiService,
    private readonly visualService: VisualRegressionService,
  ) {}

  @Get('visual-baselines')
  async listBaselines(
    @Headers('authorization') authorization: string | undefined,
    @Query() query: VisualBaselinesQueryDto,
  ) {
    const repoFullName = await this.authorize(
      authorization,
      query.repoFullName,
    );
    return this.visualService.listBaselinesForPipeline(
      repoFullName,
      query.branch,
    );
  }

  @Get('visual-baselines/file')
  async getBaselineFile(
    @Headers('authorization') authorization: string | undefined,
    @Query() query: VisualBaselineFileQueryDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const repoFullName = await this.authorize(
      authorization,
      query.repoFullName,
    );
    const png = await this.visualService.readBaselineForPipeline(
      repoFullName,
      query.branch,
      query.name,
    );
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(png, { type: 'image/png' });
  }

  @Post('visual-summary')
  @HttpCode(200)
  async ingestSummary(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: VisualSummaryBodyDto,
  ) {
    const repoFullName = await this.authorize(authorization, body.repoFullName);
    return this.visualService.ingestSummary(repoFullName, body);
  }

  @Post('visual-results/file')
  @HttpCode(200)
  @UseGuards(CiActiveTokenGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: VISUAL_MAX_PNG_BYTES,
        files: 1,
        fields: 10,
        fieldSize: 2048,
        parts: 12,
      },
    }),
  )
  async ingestFile(
    @Headers('authorization') authorization: string | undefined,
    @Body() fields: VisualResultFileFieldsDto,
    @UploadedFile() file: UploadedVisualFile | undefined,
  ) {
    const repoFullName = await this.authorize(
      authorization,
      fields.repoFullName,
    );
    return this.visualService.ingestFile(repoFullName, fields, file);
  }

  private async authorize(
    authorization: string | undefined,
    repoFullName: string,
  ): Promise<string> {
    const validated = await this.ciService.validateRun({
      token: extractBearerToken(authorization),
      repoFullName,
      stage: 'verify',
    });
    return validated.repoFullName;
  }
}
