/**
 * A deployment target's logs, normalised across providers.
 *
 * GET /projects/:projectId/deployment-targets/:targetId/logs returns
 * DeploymentLogsResponse. GET .../logs/stream is a server-sent event stream:
 * with `mode=append` each event's data is a DeploymentLogStreamEvent, without
 * it a LegacyDeploymentLogStreamEvent.
 */

export type LogLevel = 'error' | 'warn' | 'info' | 'debug';
export type LogLineType = 'app' | 'build' | 'request';
/** The filters a provider can apply server-side. Clients render only these. */
export type LogFilterKey = 'level' | 'type' | 'text' | 'instance';
export type LogDirection = 'backward' | 'forward';

export interface DeploymentLogLine {
  /** Provider line id; the dedupe key. */
  id: string;
  timestamp: string;
  message: string;
  level: LogLevel;
  type: LogLineType | null;
  instance: string | null;
  /** Every raw label the provider attached, for parity and debugging. */
  labels: Record<string, string>;
}

/** A page cursor: pass back as startTime/endTime with the same direction. */
export interface DeploymentLogsWindow {
  startTime: string;
  endTime: string;
}

/**
 * `simulated` only when live providers are switched off platform-wide (local
 * mock mode). A provider call that fails is `unavailable` with a reason and no
 * lines, never sample data.
 */
export type DeploymentLogsSource = 'live' | 'unavailable' | 'simulated';

export interface DeploymentLogsResponse {
  source: DeploymentLogsSource;
  reason?: string;
  /** Always oldest to newest, whatever direction was queried. */
  logs: DeploymentLogLine[];
  hasMore: boolean;
  /** Pass back as startTime/endTime with the same direction for the next page. */
  next: DeploymentLogsWindow | null;
  /** Filters this provider supports; clients render only these. */
  filters: LogFilterKey[];
}

/** One event of the `mode=append` stream, as the SSE `data` payload. */
export type DeploymentLogStreamEvent =
  | ({ kind: 'snapshot' } & DeploymentLogsResponse)
  | { kind: 'append'; source: DeploymentLogsSource; logs: DeploymentLogLine[] }
  | { kind: 'status'; source: 'unavailable'; reason?: string | undefined }
  | {
      /** The provider answered 429; the stream stays open and resumes after the wait. */
      kind: 'status';
      source: 'live';
      rateLimited: true;
      retryAfterMs: number;
    };

/** One event of the legacy stream: a full snapshot per tick, the rate-limit notice, or a terminal failure. */
export type LegacyDeploymentLogStreamEvent =
  | DeploymentLogsResponse
  | { source: 'simulated'; reason: string; logs: [] }
  | {
      source: 'live';
      rateLimited: true;
      retryAfterMs: number;
      logs: [];
    };
