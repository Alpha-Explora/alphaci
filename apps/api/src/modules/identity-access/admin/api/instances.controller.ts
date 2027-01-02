import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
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
import {
  INSTANCES_PORT,
  type InstancesPort,
} from '#kernel/ports/instances.port';
import { SaveInstanceDto } from './dto/save-instance.dto';
import { SuperAdminGuard } from './guards/super-admin.guard';

@Controller('admin/instances')
@UseGuards(SessionAuthGuard, SuperAdminGuard, CapabilityGuard)
@RequiresCapability('platform.instances')
export class InstancesController {
  constructor(
    @Inject(INSTANCES_PORT) private readonly instances: InstancesPort,
  ) {}

  @Get()
  list() {
    return this.instances.list();
  }

  @Post()
  add(@Req() req: Request, @Body() dto: SaveInstanceDto) {
    return this.instances.add(this.actorId(req), dto);
  }

  @Patch(':id')
  update(
    @Req() req: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SaveInstanceDto,
  ) {
    return this.instances.update(this.actorId(req), id, dto);
  }

  @Post(':id/check')
  @HttpCode(200)
  check(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.instances.check(id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Req() req: Request, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.instances.remove(this.actorId(req), id);
  }

  private actorId(req: Request): string {
    const userId = req.session?.user?.id ?? req.session?.userId;
    if (!userId)
      throw unauthorized('AUTHENTICATION_REQUIRED', 'Authentication required');
    return userId;
  }
}
