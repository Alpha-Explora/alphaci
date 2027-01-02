import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import {
  CapabilityGuard,
  RequiresCapability,
} from '#kernel/composition/index.js';
import { unauthorized } from '#kernel/http/coded-errors';
import { PlatformAdminGuard } from '#modules/identity-access/admin/index.js';
import { GithubOrganizationsService } from '../application/github-organizations.service';
import { AddGithubOrganizationDto } from './dto/add-github-organization.dto';

@Controller('admin/github-organizations')
@UseGuards(SessionAuthGuard, PlatformAdminGuard, CapabilityGuard)
@RequiresCapability('identity.github-organizations')
export class GithubOrganizationsController {
  constructor(private readonly organizations: GithubOrganizationsService) {}

  @Get()
  list() {
    return this.organizations.list();
  }

  @Post()
  add(@Req() req: Request, @Body() dto: AddGithubOrganizationDto) {
    return this.organizations.add(this.actorId(req), dto.login);
  }

  @Post(':id/check')
  @HttpCode(200)
  check(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.organizations.check(id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Req() req: Request, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.organizations.remove(this.actorId(req), id);
  }

  private actorId(req: Request): string {
    const userId = req.session?.user?.id ?? req.session?.userId;
    if (!userId)
      throw unauthorized('AUTHENTICATION_REQUIRED', 'Authentication required');
    return userId;
  }
}
