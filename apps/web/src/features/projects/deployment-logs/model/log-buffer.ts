import type {
  DeploymentLogLine,
  LogCursor,
  LogLevel,
  LogWindow,
} from './deployment-logs-types';

export const LOG_BUFFER_CAP = 2000;

export interface LogBuffer {
  lines: DeploymentLogLine[];
  atLive: boolean;
  trimmedOldest: boolean;
}

export const EMPTY_LOG_BUFFER: LogBuffer = {
  lines: [],
  atLive: true,
  trimmedOldest: false,
};

function timeOf(line: DeploymentLogLine): number {
  const value = Date.parse(line.timestamp);
  return Number.isNaN(value) ? 0 : value;
}

export function mergeLogPage(
  buffer: LogBuffer,
  page: readonly DeploymentLogLine[],
  position: 'older' | 'newer',
  cap: number = LOG_BUFFER_CAP,
): LogBuffer {
  const seen = new Set(buffer.lines.map((line) => line.id));
  const fresh: DeploymentLogLine[] = [];
  for (const line of page) {
    if (seen.has(line.id)) continue;
    seen.add(line.id);
    fresh.push(line);
  }
  if (fresh.length === 0) return buffer;

  const combined =
    position === 'newer'
      ? [...buffer.lines, ...fresh]
      : [...fresh, ...buffer.lines];
  combined.sort((a, b) => timeOf(a) - timeOf(b));

  if (combined.length <= cap) return { ...buffer, lines: combined };
  if (position === 'newer') {
    return {
      ...buffer,
      lines: combined.slice(combined.length - cap),
      trimmedOldest: true,
    };
  }
  return { ...buffer, lines: combined.slice(0, cap), atLive: false };
}

export function olderPageCursor(
  buffer: LogBuffer,
  next: LogCursor | null,
  window: LogWindow,
): LogCursor | null {
  const oldest = buffer.lines[0];
  if (buffer.trimmedOldest && oldest) {
    return { startTime: window.startTime, endTime: oldest.timestamp };
  }
  return next;
}

export function newestTimestamp(buffer: LogBuffer): string | null {
  return buffer.lines[buffer.lines.length - 1]?.timestamp ?? null;
}

export function errorCount(lines: readonly DeploymentLogLine[]): number {
  let count = 0;
  for (const line of lines) if (line.level === 'error') count += 1;
  return count;
}

export function countLinesAfter(
  lines: readonly DeploymentLogLine[],
  seenId: string | null,
): number {
  if (!seenId) return 0;
  const index = lines.findIndex((line) => line.id === seenId);
  return index === -1 ? lines.length : lines.length - 1 - index;
}

export type LogTone = 'danger' | 'warning' | 'default' | 'muted';

const LEVEL_TONE: Record<LogLevel, LogTone> = {
  error: 'danger',
  warn: 'warning',
  info: 'default',
  debug: 'muted',
};

export function logLevelTone(level: LogLevel): LogTone {
  return LEVEL_TONE[level] ?? 'default';
}
