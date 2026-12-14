import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { SubscriptionGuard } from '#kernel/auth/subscription.guard';
import { CapabilityGuard } from '#kernel/composition/capability.guard';
import { RequiresCapability } from '#kernel/composition/requires-capability.decorator';
import { OnpremLegacyHostsService } from '../application/onprem/onprem-legacy-hosts.service';

@Controller('workspaces/:workspaceId/onprem-legacy-hosts')
@RequiresCapability('runtime.managed-host-delivery')
@UseGuards(SessionAuthGuard, CapabilityGuard, SubscriptionGuard)
export class OnpremLegacyHostsController {
  constructor(private readonly legacyHosts: OnpremLegacyHostsService) {}
  @Get()
  list(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Req() req: Request,
  ) {
    return this.legacyHosts.list(workspaceId, req.session.user!.id);
  }
}
