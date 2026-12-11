export type LogLevel = 'error' | 'warn' | 'info' | 'debug';
export type LogLineType = 'app' | 'build' | 'request';
export type LogFilterKey = 'level' | 'type' | 'text' | 'instance';
export type LogDirection = 'backward' | 'forward';

export interface DeploymentLogLine {
  id: string;
  timestamp: string;
  message: string;
  level: LogLevel;
  type: LogLineType | null;
  instance: string | null;
  labels: Record<string, string>;
}

export interface DeploymentLogsWindow {
  startTime: string;
  endTime: string;
}

export type DeploymentLogsSource = 'live' | 'unavailable' | 'simulated';

export interface DeploymentLogsResponse {
  source: DeploymentLogsSource;
  reason?: string;
  logs: DeploymentLogLine[];
  hasMore: boolean;
  next: DeploymentLogsWindow | null;
  filters: LogFilterKey[];
}

export type DeploymentLogStreamEvent =
  | ({ kind: 'snapshot' } & DeploymentLogsResponse)
  | { kind: 'append'; source: DeploymentLogsSource; logs: DeploymentLogLine[] }
  | { kind: 'status'; source: 'unavailable'; reason?: string | undefined }
  | {
      kind: 'status';
      source: 'live';
      rateLimited: true;
      retryAfterMs: number;
    };

export type LegacyDeploymentLogStreamEvent =
  | DeploymentLogsResponse
  | { source: 'simulated'; reason: string; logs: [] }
  | {
      source: 'live';
      rateLimited: true;
      retryAfterMs: number;
      logs: [];
    };
