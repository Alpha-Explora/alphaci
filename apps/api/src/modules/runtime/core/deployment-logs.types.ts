/**
 * Deployment log DTOs shared by the application service, every provider
 * adapter, and the API layer. Living in core/ (rather than application/ or
 * infrastructure/) is deliberate: application must not import infrastructure
 * (check:application-boundaries enforces this), so the level-normalisation
 * and limit-clamping helpers below - needed by both the Render/Vercel
 * mappers AND the mock-log fallback in the application service - have to sit
 * somewhere both sides may import.
 */

import type { LogDirection, LogLevel } from '@alphaci/api-contracts';

/*
 * The response shapes are defined once in `@alphaci/api-contracts`, which the
 * web app imports too, and re-exported here.
 */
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

/** Query knobs accepted by the deployment logs endpoint and its SSE stream. */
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

/**
 * Normalises a provider's free-text level label into the fixed vocabulary
 * the API promises: error|fatal|critical -> error, warn|warning -> warn,
 * debug|trace -> debug, anything else (including missing) -> info. Shared by
 * every provider mapping and by the mock-log fallback, so a provider's
 * vocabulary only has to be taught to this one function.
 */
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

/** Clamps a caller-supplied page size to the 1..100 contract every provider shares. */
export function clampLogLimit(
  limit: number | undefined,
  fallback = 100,
): number {
  if (limit === undefined || !Number.isFinite(limit)) {
    return fallback;
  }

  return Math.min(100, Math.max(1, Math.trunc(limit)));
}
