'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import {
  getDeploymentTargetLogs,
  LOG_PAGE_LIMIT,
  openDeploymentLogStream,
} from '../data/deployment-logs-api';
import type {
  DeploymentLogLine,
  DeploymentLogsQuery,
  DeploymentLogsResponse,
  LogFilterKey,
  LogQueryFilters,
  LogSource,
  LogWindow,
} from '../model/deployment-logs-types';
import {
  errorCount,
  newestTimestamp,
  olderPageCursor,
} from '../model/log-buffer';
import {
  applyAppend,
  applyError,
  applyGapPage,
  applyOlderLoading,
  applyOlderPage,
  applyRateLimited,
  applySnapshot,
  applyStatus,
  initialLogState,
  stateFor,
  type LogState,
} from '../model/log-state';
import { LEGACY_LOG_FILTERS } from '../model/log-normalize';
import { useHiddenPause } from './use-hidden-pause';

export const LOG_SEARCH_DEBOUNCE_MS = 350;
const GAP_FILL_PAGES = 10;

const LOAD_ERROR = 'Could not load logs. Please retry.';
const OLDER_ERROR = 'Could not load older logs. Please retry.';
const CLOSED_ERROR =
  'The live log connection closed. Restart the tail to retry.';
const MALFORMED_ERROR = 'Received a malformed log update.';

export type DeploymentLogsStatus = 'idle' | 'loading' | 'ready' | 'error';
export type LogTailState = 'off' | 'connecting' | 'live' | 'paused' | 'closed';
export type OlderPageState = 'available' | 'loading' | 'none';

export interface DeploymentLogsViewModel {
  status: DeploymentLogsStatus;
  lines: DeploymentLogLine[];
  errorCount: number;
  source: LogSource | null;
  reason: string | null;
  rateLimitedUntil: number | null;
  supportedFilters: readonly LogFilterKey[];
  tail: LogTailState;
  atLive: boolean;
  older: OlderPageState;
  loadOlder: () => void;
  errorsOnly: boolean;
  toggleErrorsOnly: () => void;
  search: string;
  setSearch: (value: string) => void;
  restart: () => void;
  error: string | null;
}

function timeOf(iso: string): number {
  const value = Date.parse(iso);
  return Number.isNaN(value) ? 0 : value;
}

function logsQuery(
  type: LogQueryFilters['type'],
  errorsOnly: boolean,
  text: string,
): DeploymentLogsQuery {
  return {
    limit: LOG_PAGE_LIMIT,
    ...(type ? { type: [type] } : {}),
    ...(errorsOnly ? { level: ['error' as const] } : {}),
    ...(text ? { text } : {}),
  };
}

function deriveStatus(
  state: LogState,
  key: string,
  on: boolean,
): DeploymentLogsStatus {
  if (!on) return 'idle';
  if (state.key !== key || !state.received) {
    return state.key === key && state.error ? 'error' : 'loading';
  }
  return 'ready';
}

function readState(state: LogState, key: string, on: boolean) {
  return {
    status: deriveStatus(state, key, on),
    lines: state.buffer.lines,
    errorCount: errorCount(state.buffer.lines),
    source: state.source,
    reason: state.reason,
    rateLimitedUntil: state.rateLimitedUntil,
    supportedFilters: state.filters ?? LEGACY_LOG_FILTERS,
    atLive: state.buffer.atLive,
    error: state.error,
  };
}

function deriveTail(
  on: boolean,
  logWindow: LogWindow | null,
  paused: boolean,
  received: boolean,
): LogTailState {
  if (!on || !logWindow) return 'off';
  if (logWindow.endTime !== null) return 'closed';
  if (paused) return 'paused';
  return received ? 'live' : 'connecting';
}

function deriveOlder(state: LogState, current: boolean): OlderPageState {
  if (!current) return 'none';
  if (state.older === 'loading') return 'loading';
  const more =
    state.buffer.trimmedOldest || (state.hasMore && state.next !== null);
  return more ? 'available' : 'none';
}

function readOptions(options: {
  projectId: string;
  targetId: string;
  window: LogWindow | null;
  filters?: LogQueryFilters;
  enabled?: boolean;
}) {
  const windowStart = options.window?.startTime ?? null;
  return {
    windowStart,
    windowEnd: options.window?.endTime ?? null,
    type: options.filters?.type ?? null,
    on:
      options.enabled !== false &&
      Boolean(options.projectId && options.targetId && windowStart),
  };
}

interface GapFill {
  projectId: string;
  targetId: string;
  query: DeploymentLogsQuery;
  from: DeploymentLogsResponse['next'];
  until: string;
  isCurrent: () => boolean;
  merge: (logs: DeploymentLogLine[]) => void;
}

async function fillGap(fill: GapFill): Promise<void> {
  let cursor = fill.from;
  for (let page = 0; cursor && page < GAP_FILL_PAGES; page += 1) {
    const response = await getDeploymentTargetLogs(
      fill.projectId,
      fill.targetId,
      {
        ...fill.query,
        ...cursor,
        direction: 'backward',
      },
    );
    if (!fill.isCurrent()) return;
    fill.merge(response.logs);
    const oldest = response.logs[0];
    if (!response.hasMore || !oldest) return;
    if (timeOf(oldest.timestamp) <= timeOf(fill.until)) return;
    cursor = response.next;
  }
}

export function useDeploymentLogsViewModel(options: {
  projectId: string;
  targetId: string;
  window: LogWindow | null;
  filters?: LogQueryFilters;
  enabled?: boolean;
}): DeploymentLogsViewModel {
  const { projectId, targetId, window: logWindow } = options;
  const { windowStart, windowEnd, type, on } = readOptions(options);

  const [errorsOnly, setErrorsOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [text, setText] = useState('');
  const [nonce, setNonce] = useState(0);
  const paused = useHiddenPause();

  const key = JSON.stringify([
    projectId,
    targetId,
    windowStart,
    windowEnd,
    type,
    errorsOnly,
    text,
    nonce,
  ]);
  const query = useMemo(
    () => logsQuery(type, errorsOnly, text),
    [type, errorsOnly, text],
  );

  const [state, setState] = useState<LogState>(() => initialLogState(key));
  const stateRef = useRef(state);
  const keyRef = useRef(key);
  useEffect(() => {
    stateRef.current = state;
    keyRef.current = key;
  }, [state, key]);

  useEffect(() => {
    const timer = setTimeout(
      () => setText(search.trim()),
      LOG_SEARCH_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!on || !windowStart || windowEnd !== null || paused) return;
    const held = stateFor(stateRef.current, key).buffer;
    const resumeFrom = newestTimestamp(held);

    const stream = openDeploymentLogStream(
      projectId,
      targetId,
      { ...query, startTime: resumeFrom ?? windowStart },
      {
        onEvent: (event) => {
          if (event.kind === 'append') {
            setState((prev) =>
              applyAppend(prev, key, event.source, event.logs),
            );
            return;
          }
          if (event.kind === 'status') {
            setState((prev) =>
              event.rateLimited
                ? applyRateLimited(prev, key, event.retryAfterMs, Date.now())
                : applyStatus(prev, key, event.source, event.reason),
            );
            return;
          }
          const until = newestTimestamp(stateFor(stateRef.current, key).buffer);
          setState((prev) => applySnapshot(prev, key, event));
          if (!until || !event.hasMore || !event.next) return;
          void fillGap({
            projectId,
            targetId,
            query,
            from: event.next,
            until,
            isCurrent: () => keyRef.current === key,
            merge: (logs) => setState((prev) => applyGapPage(prev, key, logs)),
          }).catch(() => undefined);
        },
        onError: (reason) => {
          const message = reason === 'closed' ? CLOSED_ERROR : MALFORMED_ERROR;
          setState((prev) => applyError(prev, key, message));
        },
      },
    );
    return () => stream.close();
  }, [on, key, query, projectId, targetId, windowStart, windowEnd, paused]);

  useEffect(() => {
    if (!on || !windowStart || windowEnd === null) return;
    let active = true;
    getDeploymentTargetLogs(projectId, targetId, {
      ...query,
      startTime: windowStart,
      endTime: windowEnd,
      direction: 'backward',
    })
      .then((page) => {
        if (active) setState((prev) => applySnapshot(prev, key, page));
      })
      .catch(() => {
        if (active) setState((prev) => applyError(prev, key, LOAD_ERROR));
      });
    return () => {
      active = false;
    };
  }, [on, key, query, projectId, targetId, windowStart, windowEnd]);

  const current = stateFor(state, key);
  const older = deriveOlder(current, on && current.received);

  function loadOlder() {
    if (!logWindow || older !== 'available') return;
    const cursor = olderPageCursor(current.buffer, current.next, logWindow);
    if (!cursor) return;
    setState((prev) => applyOlderLoading(prev, key));
    getDeploymentTargetLogs(projectId, targetId, {
      ...query,
      ...cursor,
      direction: 'backward',
    })
      .then((page) => setState((prev) => applyOlderPage(prev, key, page)))
      .catch(() =>
        setState((prev) =>
          prev.key === key ? applyError(prev, key, OLDER_ERROR) : prev,
        ),
      );
  }

  return {
    ...readState(current, key, on),
    tail: deriveTail(on, logWindow, paused, current.received),
    older,
    loadOlder,
    errorsOnly,
    toggleErrorsOnly: () => setErrorsOnly((value) => !value),
    search,
    setSearch,
    restart: () => setNonce((value) => value + 1),
  };
}
