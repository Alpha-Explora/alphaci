export type PlaywrightLiveStatus =
  | 'queued'
  | 'starting'
  | 'running'
  | 'passed'
  | 'failed'
  | 'cancelled'
  | 'timedout'
  | 'unknown';

export type PlaywrightLiveTestStatus =
  'passed' | 'failed' | 'skipped' | 'unknown';

export interface PlaywrightLiveRunningTest {
  id: string;
  file: string | null;
  title: string;
  project: string | null;
  startedAt: string | null;
}

export interface PlaywrightLiveTest {
  id: string;
  file: string | null;
  title: string;
  project: string | null;
  status: PlaywrightLiveTestStatus;
  durationMs: number | null;
  error: string | null;
}

export interface PlaywrightLiveRun {
  runId: number | null;
  runAttempt: number | null;
  commitSha: string | null;
  branch: string | null;
  status: PlaywrightLiveStatus;
  stage: string | null;
  startedAt: string | null;
  updatedAt: string | null;
  finishedAt: string | null;
  total: number | null;
  done: number;
  passed: number;
  failed: number;
  skipped: number;
  running: PlaywrightLiveRunningTest[];
  tests: PlaywrightLiveTest[];
}
