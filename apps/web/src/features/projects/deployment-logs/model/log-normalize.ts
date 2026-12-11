import type {
  DeploymentLogLine,
  DeploymentLogsResponse,
  DeploymentLogStreamEvent,
  LogFilterKey,
  LogLevel,
  LogSource,
  LogType,
} from './deployment-logs-types';

const LEVELS: ReadonlySet<string> = new Set(['error', 'warn', 'info', 'debug']);
const TYPES: ReadonlySet<string> = new Set(['app', 'build', 'request']);
const SOURCES: ReadonlySet<string> = new Set([
  'live',
  'unavailable',
  'simulated',
]);

export const LEGACY_LOG_FILTERS: readonly LogFilterKey[] = ['type'];

type Raw = Record<string, unknown>;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function level(value: unknown): LogLevel {
  return typeof value === 'string' && LEVELS.has(value)
    ? (value as LogLevel)
    : 'info';
}

function lineType(value: unknown): LogType | null {
  return typeof value === 'string' && TYPES.has(value)
    ? (value as LogType)
    : null;
}

function labels(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value as Raw)) {
    if (typeof entry === 'string') out[key] = entry;
  }
  return out;
}

export function normalizeLogLine(raw: Raw): DeploymentLogLine {
  const timestamp = text(raw.timestamp);
  const message = text(raw.message);
  return {
    id: text(raw.id) || `${timestamp}#${message}`,
    timestamp,
    message,
    level: level(raw.level),
    type: lineType(raw.type),
    instance: typeof raw.instance === 'string' ? raw.instance : null,
    labels: labels(raw.labels),
  };
}

function lines(value: unknown): DeploymentLogLine[] {
  return Array.isArray(value)
    ? value
        .filter((entry) => entry && typeof entry === 'object')
        .map(normalizeLogLine)
    : [];
}

function source(value: unknown): LogSource {
  return typeof value === 'string' && SOURCES.has(value)
    ? (value as LogSource)
    : 'unavailable';
}

function cursor(value: unknown): DeploymentLogsResponse['next'] {
  if (!value || typeof value !== 'object') return null;
  const { startTime, endTime } = value as Raw;
  return typeof startTime === 'string' && typeof endTime === 'string'
    ? { startTime, endTime }
    : null;
}

function filters(value: unknown): LogFilterKey[] {
  return Array.isArray(value)
    ? (value.filter((entry) => typeof entry === 'string') as LogFilterKey[])
    : [...LEGACY_LOG_FILTERS];
}

function reason(value: unknown): { reason?: string } {
  return typeof value === 'string' && value ? { reason: value } : {};
}

function rateLimit(raw: Raw): { rateLimited?: true; retryAfterMs?: number } {
  if (raw.rateLimited !== true) return {};
  const wait = raw.retryAfterMs;
  const valid = typeof wait === 'number' && Number.isFinite(wait) && wait >= 0;
  return valid
    ? { rateLimited: true, retryAfterMs: wait }
    : { rateLimited: true };
}

export function normalizeLogsResponse(raw: Raw): DeploymentLogsResponse {
  return {
    ...rateLimit(raw),
    source: source(raw.source),
    ...reason(raw.reason),
    logs: lines(raw.logs),
    hasMore: raw.hasMore === true,
    next: cursor(raw.next),
    filters: filters(raw.filters),
  };
}

export function normalizeStreamEvent(raw: Raw): DeploymentLogStreamEvent {
  if (raw.kind === 'append') {
    return {
      kind: 'append',
      source: source(raw.source),
      logs: lines(raw.logs),
    };
  }
  if (raw.kind === 'status') {
    return {
      kind: 'status',
      source: source(raw.source),
      ...reason(raw.reason),
      ...rateLimit(raw),
    };
  }
  return { kind: 'snapshot', ...normalizeLogsResponse(raw) };
}
