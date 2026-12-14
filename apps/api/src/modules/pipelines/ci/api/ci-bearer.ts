import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';

import { CiService } from '../application/ci.service';

export function extractBearerToken(authorization: string | undefined): string {
  const value = authorization ?? '';
  const hasScheme =
    value.slice(0, 6).toLowerCase() === 'bearer' && /\s/.test(value.charAt(6));
  const token = hasScheme ? value.slice(7).trim() : '';
  if (token === '' || /[\r\n]/.test(token)) {
    throw new UnauthorizedException('Bearer CI token is required');
  }
  return token;
}

@Injectable()
export class CiActiveTokenGuard implements CanActivate {
  constructor(private readonly ciService: CiService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    await this.ciService.assertActiveToken(
      extractBearerToken(request.headers.authorization),
    );
    return true;
  }
}
