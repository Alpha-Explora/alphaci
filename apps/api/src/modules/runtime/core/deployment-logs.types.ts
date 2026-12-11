import type { LogDirection, LogLevel } from '@alphaci/api-contracts';

export type {
  DeploymentLogLine,
  DeploymentLogsResponse,
  DeploymentLogsSource,
  DeploymentLogsWindow,
  LogDirection,
  LogFilterKey,
  LogLevel,
  LogLineType,
} from '@alphaci/api-contracts';

export interface DeploymentLogsQuery {
  startTime?: string;
  endTime?: string;
  direction?: LogDirection;
  limit?: number;
  type?: string[];
  level?: string[];
  text?: string;
  instance?: string[];
}

export function normalizeLogLevel(
  rawLevel: string | null | undefined,
): LogLevel {
  const level = rawLevel?.trim().toLowerCase();
  if (level === 'error' || level === 'fatal' || level === 'critical') {
    return 'error';
  }
  if (level === 'warn' || level === 'warning') {
    return 'warn';
  }
  if (level === 'debug' || level === 'trace') {
    return 'debug';
  }

  return 'info';
}

export function clampLogLimit(
  limit: number | undefined,
  fallback = 100,
): number {
  if (limit === undefined || !Number.isFinite(limit)) {
    return fallback;
  }

  return Math.min(100, Math.max(1, Math.trunc(limit)));
}
