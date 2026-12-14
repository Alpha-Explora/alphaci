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

export type PlaywrightLiveBranch = 'uat' | 'main';

export type PlaywrightLiveStatus =
  | 'queued'
  | 'starting'
  | 'running'
  | 'passed'
  | 'failed'
  | 'cancelled'
  | 'timedout';

export interface PlaywrightLiveRun extends Omit<
  PlaywrightLiveRunFacts,
  'status'
> {
  status: PlaywrightLiveStatus;
  stage: string | null;
}

export interface PlaywrightLiveResponse {
  run: PlaywrightLiveRun | null;
}
