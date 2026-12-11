import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { SubscriptionGuard } from '#kernel/auth/subscription.guard';
import { CapabilityGuard } from '#kernel/composition/capability.guard';
import { RequiresCapability } from '#kernel/composition/requires-capability.decorator';
import {
  ProvisionEnvVarsDto,
  ValidateEnvTextDto,
} from './dto/provision-env-vars.dto';
import { EnvVarsService } from '../application/env-vars.service';

@Controller('projects/:projectId/env-vars')
@RequiresCapability('runtime.env-provisioning')
@UseGuards(SessionAuthGuard, CapabilityGuard, SubscriptionGuard)
export class EnvVarsController {
  constructor(private readonly service: EnvVarsService) {}

  @Get()
  async list(@Req() req: Request, @Param('projectId') projectId: string) {
    const userId = this.requireUserId(req);
    await this.service.assertHttpAccess(projectId, userId);
    return this.service.listEnvMetadata(projectId, userId);
  }

  @Post('provision')
  async provision(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Body() body: ProvisionEnvVarsDto,
  ) {
    const userId = this.requireUserId(req);
    await this.service.assertHttpAccess(projectId, userId);
    return this.service.provisionEnvVars(projectId, userId, body);
  }

  @Post('validate')
  async validate(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Body() body: ValidateEnvTextDto,
  ) {
    const userId = this.requireUserId(req);
    await this.service.assertHttpAccess(projectId, userId);
    return this.service.validateEnvText(projectId, userId, body);
  }

  @Delete(':metadataId')
  async remove(
    @Req() req: Request,
    @Param('projectId') projectId: string,
    @Param('metadataId') metadataId: string,
  ) {
    const userId = this.requireUserId(req);
    await this.service.assertHttpAccess(projectId, userId);
    return this.service.deleteEnvMetadata(projectId, metadataId, userId);
  }

  private requireUserId(req: Request): string {
    const userId = req.session.user?.id ?? req.session.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }
    return userId;
  }
}
