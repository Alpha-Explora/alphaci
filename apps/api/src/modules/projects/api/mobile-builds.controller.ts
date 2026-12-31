import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { SubscriptionGuard } from '#kernel/auth/subscription.guard';
import {
  CapabilityGuard,
  RequiresCapability,
} from '#kernel/composition/index.js';
import { QueryString } from '#kernel/http/query-string.decorator';
import { MobileBuildsService } from '../application/mobile-builds/mobile-builds.service';
import { SetupMobileBuildsDto } from './dto/setup-mobile-builds.dto';
import { requireUserId } from './qa-request-context';

@Controller('projects/:projectId/mobile-builds')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.mobile-builds')
export class MobileBuildsController {
  constructor(private readonly mobileBuilds: MobileBuildsService) {}

  @Get()
  list(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @QueryString('branch') branch?: string,
  ) {
    return this.mobileBuilds.list(projectId, this.caller(req), branch);
  }

  @Get(':assetId/download-link')
  downloadLink(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('assetId', ParseIntPipe) assetId: number,
  ) {
    return this.mobileBuilds.downloadLink(projectId, assetId, this.caller(req));
  }

  @Post('setup')
  @HttpCode(200)
  @UseGuards(SubscriptionGuard)
  setUp(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Body() body: SetupMobileBuildsDto,
  ) {
    return this.mobileBuilds.setUp(projectId, this.caller(req), body);
  }

  private caller(req: Request) {
    return {
      userId: requireUserId(req),
      oauthToken: req.session.githubAccessToken ?? null,
    };
  }
}
