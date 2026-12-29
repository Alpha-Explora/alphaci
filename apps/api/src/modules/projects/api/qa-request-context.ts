import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';

import type { QaReportFormat } from '../application/qa-runs/qa-report.contracts';
import type { QaRunActorContext } from '../application/qa-runs/qa-runs.contracts';

export function parseReportFormat(raw: string | undefined): QaReportFormat {
  if (raw === undefined || raw === 'json') {
    return 'json';
  }
  if (raw === 'md' || raw === 'markdown') {
    return 'md';
  }
  if (raw === 'xlsx' || raw === 'excel') {
    return 'xlsx';
  }
  throw new BadRequestException(
    `Unsupported report format "${raw}"; use "json", "md" or "xlsx".`,
  );
}

export function requireUserId(req: Request): string {
  const userId = req.session.user?.id ?? req.session.userId;
  if (!userId) {
    throw new UnauthorizedException('Authentication required');
  }
  return userId;
}

function requireUserLogin(req: Request): string {
  const login = req.session.user?.login;
  if (!login) {
    throw new UnauthorizedException('Authentication required');
  }
  return login;
}

export function actorContext(req: Request): QaRunActorContext {
  return {
    userId: requireUserId(req),
    userLogin: requireUserLogin(req),
    userName: req.session.user?.name,
    oauthToken: req.session.githubAccessToken ?? null,
  };
}

export function parseLimit(limit: string | undefined): number | undefined {
  if (limit === undefined) {
    return undefined;
  }
  const parsed = Number.parseInt(limit, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}
