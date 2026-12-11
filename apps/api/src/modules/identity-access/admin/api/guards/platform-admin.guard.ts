import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';

import { PlatformAdminAccessService } from '../../application/platform-admin-access.service';

@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(
    private readonly platformAdminAccessService: PlatformAdminAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const userId = request.session?.user?.id ?? request.session?.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    const platformRole = await this.platformAdminAccessService.findRole(userId);
    if (platformRole === 'super_admin') {
      return true;
    }

    const appRole = await this.platformAdminAccessService.findAppRole(userId);
    if (appRole === 'admin') {
      return true;
    }

    throw new ForbiddenException('Admin access required');
  }
}
