import type {
  DeploymentLogLine,
  DeploymentLogsResponse as WireDeploymentLogsResponse,
  DeploymentLogsSource,
  DeploymentLogsWindow,
  LogLevel,
  LogLineType,
} from '@/shared/api/contracts';

/**
 * Deployment log shapes as this feature holds them. The wire types come from
 * @alphaci/api-contracts; log-normalize reads every payload into these, and
 * also reads an older backend's, so the stream events here are looser than
 * the wire's. Lines always arrive oldest to newest, whatever the direction.
 */
export type {
  DeploymentLogLine,
  LogFilterKey,
  LogLevel,
} from '@/shared/api/contracts';
export type LogType = LogLineType;
export type LogSource = DeploymentLogsSource;
/** A page cursor: pass back as startTime/endTime with the same direction. */
export type LogCursor = DeploymentLogsWindow;

export interface DeploymentLogsResponse extends WireDeploymentLogsResponse {
  /**
   * Legacy (non-append) mode only: the provider rate-limited this read and the
   * backend kept the connection. `logs` is empty then, and the lines already
   * shown are still true.
   */
  rateLimited?: boolean;
  /** How long the backend waits before reading again. Absent when not sent or invalid. */
  retryAfterMs?: number;
}

/** One event of the `mode=append` stream, as log-normalize returns it. */
export type DeploymentLogStreamEvent =
  | ({ kind: 'snapshot' } & DeploymentLogsResponse)
  | { kind: 'append'; source: LogSource; logs: DeploymentLogLine[] }
  | {
      kind: 'status';
      source: LogSource;
      reason?: string;
      /** The provider answered 429; the stream stays open and resumes after the cooldown. */
      rateLimited?: boolean;
      retryAfterMs?: number;
    };

/**
 * The span of time a log view covers. `endTime: null` is the current deploy:
 * still running, so the view live-tails it.
 */
export interface LogWindow {
  startTime: string;
  endTime: string | null;
}

/** Query filters the reader picks. Empty means everything. */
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

/** Where a log view should open, handed from the Overview card to Hosting. */
export interface DeploymentLogFocus {
  targetId: string;
  window: LogWindow | null;
}
