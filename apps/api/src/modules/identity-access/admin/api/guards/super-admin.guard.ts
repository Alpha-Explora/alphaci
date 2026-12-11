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
export class SuperAdminGuard implements CanActivate {
  constructor(
    private readonly platformAdminAccessService: PlatformAdminAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const userId = request.session?.user?.id ?? request.session?.userId;
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    const role = await this.platformAdminAccessService.findRole(userId);
    if (role !== 'super_admin') {
      throw new ForbiddenException('Super-admin access required');
    }

    return true;
  }
}
