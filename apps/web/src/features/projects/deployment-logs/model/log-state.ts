import type {
  DeploymentLogLine,
  DeploymentLogsResponse,
  LogCursor,
  LogFilterKey,
  LogSource,
} from './deployment-logs-types';
import { EMPTY_LOG_BUFFER, mergeLogPage, type LogBuffer } from './log-buffer';
import { cooldownEnd } from './log-rate-limit';

export interface LogState {
  key: string;
  received: boolean;
  buffer: LogBuffer;
  next: LogCursor | null;
  hasMore: boolean;
  lookbackDays: number | null;
  source: LogSource | null;
  reason: string | null;
  rateLimitedUntil: number | null;
  filters: LogFilterKey[] | null;
  error: string | null;
  older: 'idle' | 'loading';
}

export function initialLogState(key: string): LogState {
  return {
    key,
    received: false,
    buffer: EMPTY_LOG_BUFFER,
    next: null,
    hasMore: false,
    lookbackDays: null,
    source: null,
    reason: null,
    rateLimitedUntil: null,
    filters: null,
    error: null,
    older: 'idle',
  };
}

export function stateFor(state: LogState, key: string): LogState {
  return state.key === key ? state : initialLogState(key);
}

function sourceFields(source: LogSource, reason: string | undefined) {
  return { source, reason: source === 'live' ? null : (reason ?? null) };
}

export function applySnapshot(
  state: LogState,
  key: string,
  page: DeploymentLogsResponse,
  now: number = Date.now(),
): LogState {
  const current = stateFor(state, key);
  const merged = mergeLogPage(current.buffer, page.logs, 'newer');
  const seed = !current.received;
  return {
    ...current,
    ...sourceFields(page.source, page.reason),
    received: true,
    buffer: merged,
    next: seed ? page.next : current.next,
    hasMore: seed ? page.hasMore : current.hasMore,
    lookbackDays: page.lookbackDays ?? null,
    filters: page.filters,
    rateLimitedUntil: page.rateLimited
      ? cooldownEnd(now, page.retryAfterMs)
      : null,
    error: null,
  };
}

export function applyAppend(
  state: LogState,
  key: string,
  source: LogSource,
  logs: readonly DeploymentLogLine[],
): LogState {
  if (state.key !== key) return state;
  const buffer = state.buffer.atLive
    ? mergeLogPage(state.buffer, logs, 'newer')
    : state.buffer;
  return {
    ...state,
    ...sourceFields(source, undefined),
    buffer,
    received: true,
    rateLimitedUntil: null,
  };
}

export function applyGapPage(
  state: LogState,
  key: string,
  logs: readonly DeploymentLogLine[],
): LogState {
  if (state.key !== key) return state;
  return { ...state, buffer: mergeLogPage(state.buffer, logs, 'newer') };
}

export function applyStatus(
  state: LogState,
  key: string,
  source: LogSource,
  reason: string | undefined,
): LogState {
  return { ...stateFor(state, key), ...sourceFields(source, reason) };
}

export function applyRateLimited(
  state: LogState,
  key: string,
  retryAfterMs: number | undefined,
  now: number,
): LogState {
  return {
    ...stateFor(state, key),
    rateLimitedUntil: cooldownEnd(now, retryAfterMs),
  };
}

export function applyError(
  state: LogState,
  key: string,
  error: string,
): LogState {
  return { ...stateFor(state, key), error, older: 'idle' };
}

export function applyOlderLoading(state: LogState, key: string): LogState {
  if (state.key !== key) return state;
  return { ...state, older: 'loading', error: null };
}

export function applyOlderPage(
  state: LogState,
  key: string,
  page: DeploymentLogsResponse,
): LogState {
  if (state.key !== key) return state;
  const merged = mergeLogPage(state.buffer, page.logs, 'older');
  return {
    ...state,
    buffer: { ...merged, trimmedOldest: false },
    next: page.next,
    hasMore: page.hasMore,
    older: 'idle',
  };
}
