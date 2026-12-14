import type {
  DeploymentLogLine,
  DeploymentLogsResponse,
  DeploymentLogsSource,
  DeploymentLogsWindow,
  LogLevel,
  LogLineType,
} from '@/shared/api/contracts';

export type {
  DeploymentLogLine,
  DeploymentLogsResponse,
  LogFilterKey,
  LogLevel,
} from '@/shared/api/contracts';
export type LogType = LogLineType;
export type LogSource = DeploymentLogsSource;
export type LogCursor = DeploymentLogsWindow;

export type DeploymentLogStreamEvent =
  | ({ kind: 'snapshot' } & DeploymentLogsResponse)
  | { kind: 'append'; source: LogSource; logs: DeploymentLogLine[] }
  | {
      kind: 'status';
      source: LogSource;
      reason?: string;
      rateLimited?: boolean;
      retryAfterMs?: number;
    };

export interface LogWindow {
  startTime: string;
  endTime: string | null;
}

export interface LogQueryFilters {
  type?: Exclude<LogType, 'request'> | null;
}

export interface DeploymentLogsQuery {
  startTime?: string;
  endTime?: string | null;
  direction?: 'backward' | 'forward';
  limit?: number;
  type?: readonly string[];
  level?: readonly LogLevel[];
  text?: string;
  instance?: readonly string[];
}

export interface DeploymentLogFocus {
  targetId: string;
  window: LogWindow | null;
}
