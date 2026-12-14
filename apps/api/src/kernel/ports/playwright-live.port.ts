export type PlaywrightLiveRunState =
  'running' | 'passed' | 'failed' | 'timedout' | 'interrupted';

export type PlaywrightLiveTestStatus =
  'passed' | 'failed' | 'skipped' | 'timedOut' | 'interrupted';

export interface PlaywrightLiveTestIdentity {
  id: string;
  file: string;
  title: string;
  project: string;
}

export interface PlaywrightLiveRunningTest extends PlaywrightLiveTestIdentity {
  startedAt: string | null;
}

export interface PlaywrightLiveFinishedTest extends PlaywrightLiveTestIdentity {
  status: PlaywrightLiveTestStatus;
  durationMs: number | null;
  error: string | null;
}

export interface PlaywrightLiveRunFacts {
  runId: number;
  runAttempt: number;
  commitSha: string;
  branch: string;
  status: PlaywrightLiveRunState;
  startedAt: string | null;
  updatedAt: string;
  finishedAt: string | null;
  total: number | null;
  done: number;
  passed: number;
  failed: number;
  skipped: number;
  running: PlaywrightLiveRunningTest[];
  tests: PlaywrightLiveFinishedTest[];
}

export interface PlaywrightLivePort {
  getLatestRun(
    repoFullName: string,
    branch: string,
  ): Promise<PlaywrightLiveRunFacts | null>;
}

export const PLAYWRIGHT_LIVE_PORT = Symbol('PLAYWRIGHT_LIVE_PORT');
