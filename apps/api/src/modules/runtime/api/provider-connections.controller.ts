import {
  Body,
  Controller,
  Delete,
  Param,
  Post,
  Req,
  Get,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import type {
  ProviderConnection,
  RevokeProviderConnectionResponse,
} from '@alphaci/api-contracts';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { SubscriptionGuard } from '#kernel/auth/subscription.guard';
import { CapabilityGuard } from '#kernel/composition/capability.guard';
import { RequiresCapability } from '#kernel/composition/requires-capability.decorator';
import { CreateProviderConnectionDto } from './dto/create-provider-connection.dto';
import { ProviderConnectionsService } from '../application/provider-connections.service';

@Controller('provider-connections')
@RequiresCapability('runtime.env-provisioning')
@UseGuards(SessionAuthGuard, CapabilityGuard, SubscriptionGuard)
export class ProviderConnectionsController {
  constructor(private readonly service: ProviderConnectionsService) {}

  @Get()
  list(@Req() req: Request): Promise<ProviderConnection[]> {
    return this.service.listProviderConnections(req.session.user!.id);
  }

  @Post()
  create(
    @Req() req: Request,
    @Body() body: CreateProviderConnectionDto,
  ): Promise<ProviderConnection> {
    return this.service.createProviderConnection(req.session.user!.id, body);
  }

  @Delete(':id')
  revoke(
    @Req() req: Request,
    @Param('id') id: string,
  ): Promise<RevokeProviderConnectionResponse> {
    return this.service.revokeProviderConnection(id, req.session.user!.id);
  }
}
