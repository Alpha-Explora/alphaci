import { UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';

import type { DirectoryCaller } from '../domain/directory.types';

export function directoryCallerFrom(req: Request): DirectoryCaller {
  const userId = req.session.user?.id ?? req.session.userId;
  if (!userId) {
    throw new UnauthorizedException('Authentication required');
  }
  return { userId, githubToken: req.session.githubAccessToken ?? null };
}
