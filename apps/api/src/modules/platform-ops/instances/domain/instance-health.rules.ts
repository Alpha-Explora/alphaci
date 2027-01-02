import type {
  InstanceOutage,
  InstanceOutageState,
  InstanceState,
} from '@alphaci/api-contracts';

export const FAILURES_BEFORE_DOWN = 3;
const DAY_MS = 24 * 60 * 60_000;
export const UP_WINDOW_MS = 30 * DAY_MS;
const SHORTEST_WINDOW_MS = 60 * 60_000;
const VERSION = /^[\w.+-]{1,64}$/;

export type HealthReading =
  | {
      state: 'working' | 'problem';
      version: string | null;
      uptimeSeconds: number | null;
    }
  | { state: 'not_answering' };

export interface CheckedState {
  state: InstanceState;
  failures: number;
  failingSince: Date | null;
}

export interface CheckOutcome extends CheckedState {
  closeOutage: boolean;
  openOutage: { state: InstanceOutageState; startedAt: Date } | null;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

export function readHealth(body: unknown): HealthReading {
  const health = record(body);
  const checks = record(health?.['checks']);
  if (!health || !checks || typeof health['status'] !== 'string')
    return { state: 'not_answering' };
  const commit = record(health['deploy'])?.['gitCommit'];
  const uptime = health['uptimeSeconds'];
  return {
    state:
      health['status'] === 'ok' && checks['database'] === true
        ? 'working'
        : 'problem',
    version:
      typeof commit === 'string' && commit !== 'unknown' && VERSION.test(commit)
        ? commit
        : null,
    uptimeSeconds:
      typeof uptime === 'number' && Number.isFinite(uptime) && uptime >= 0
        ? uptime
        : null,
  };
}

export function applyCheck(
  current: CheckedState,
  result: InstanceOutageState | 'working',
  now: Date,
): CheckOutcome {
  if (result === 'working') {
    return {
      state: 'working',
      failures: 0,
      failingSince: null,
      closeOutage: true,
      openOutage: null,
    };
  }
  const failures = current.failures + 1;
  const failingSince = current.failingSince ?? now;
  const isDown =
    failures >= FAILURES_BEFORE_DOWN || current.state !== 'working';
  const state = isDown ? result : current.state;
  const changed = state !== current.state;
  const wasDown =
    current.state === 'problem' || current.state === 'not_answering';
  return {
    state,
    failures,
    failingSince,
    closeOutage: changed && wasDown,
    openOutage: changed
      ? { state: result, startedAt: wasDown ? now : failingSince }
      : null,
  };
}

export function upPercent(
  outages: readonly InstanceOutage[],
  watchedSince: Date,
  now: Date,
): number | null {
  const start = Math.max(watchedSince.getTime(), now.getTime() - UP_WINDOW_MS);
  const window = now.getTime() - start;
  if (window < SHORTEST_WINDOW_MS) return null;
  const down = outages.reduce((total, outage) => {
    const from = Math.max(new Date(outage.startedAt).getTime(), start);
    const to = outage.endedAt
      ? new Date(outage.endedAt).getTime()
      : now.getTime();
    return total + Math.max(0, to - from);
  }, 0);
  return Math.max(0, Math.floor((1 - down / window) * 10_000) / 100);
}
