'use client';

import { useEffect, useState } from 'react';

import { projectQaRunsRepository } from '../../data/project-qa-runs-repository';
import { useIterationEpoch } from '../../iteration';
import type {
  HeadStatus,
  ProjectQaRun,
  ProjectRunCurrent,
} from '../../model/project-run-types';
import { qaActionError } from '../../model/qa-run-rules';
import type { QaActionError } from '../../model/qa-run-types';
import { errorStatus } from '../../model/wire-readers';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type ProjectRunViewStatus =
  'idle' | 'loading' | 'ready' | 'error' | 'unavailable' | 'starting';

export interface ProjectRunViewModel {
  status: ProjectRunViewStatus;
  error: string | null;
  run: ProjectQaRun | null;
  heads: HeadStatus[];
  stale: boolean;
  requirementsChanged: boolean;
  startError: QaActionError | null;
  lastStart: 'created' | 'existing' | null;
  start: () => Promise<void>;
  applyRun: (run: ProjectQaRun) => void;
  reload: () => void;
  refresh: () => void;
}

interface LoadResult {
  key: string;
  data: ProjectRunCurrent | null;
  error: string | null;
  missing: boolean;
}

const LOAD_ERROR = 'QA testing could not be loaded. Try again in a moment.';
const START_ERROR = 'QA testing could not be started. Try again in a moment.';

function viewStatus(
  active: boolean,
  current: LoadResult | null,
  starting: boolean,
): ProjectRunViewStatus {
  if (!active) return 'idle';
  if (starting) return 'starting';
  if (!current) return 'loading';
  if (current.missing) return 'unavailable';
  return current.error ? 'error' : 'ready';
}

function loadedView(current: LoadResult | null) {
  const data = current?.data;
  if (!data) {
    return {
      error: current?.error ?? null,
      run: null,
      heads: [],
      stale: false,
      requirementsChanged: false,
    };
  }
  return {
    error: null,
    run: data.run,
    heads: data.heads,
    stale: data.stale,
    requirementsChanged: data.requirementsChanged,
  };
}

function forProject<T>(
  entry: { key: string; value: T } | null,
  key: string,
): T | null {
  return entry && entry.key === key ? entry.value : null;
}

function fromRun(run: ProjectQaRun): ProjectRunCurrent {
  return {
    run,
    heads: run.repositories,
    stale: run.stale,
    requirementsChanged: run.requirementsChanged,
  };
}

export function useProjectRunViewModel(options: {
  deliveryProjectId: string | null;
  enabled: boolean;
}): ProjectRunViewModel {
  const { deliveryProjectId, enabled } = options;
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<LoadResult | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<{
    key: string;
    value: QaActionError;
  } | null>(null);
  const [lastStart, setLastStart] = useState<{
    key: string;
    value: 'created' | 'existing';
  } | null>(null);
  const requests = useLatestRequestSequence();
  const active = enabled && Boolean(deliveryProjectId);
  const projectKey = deliveryProjectId ?? '';
  const epoch = useIterationEpoch(deliveryProjectId);
  const key = `${projectKey}|${String(nonce)}|${String(epoch)}`;

  useEffect(() => {
    if (!active || !deliveryProjectId) return;
    const lease = requests.begin();
    projectQaRunsRepository
      .current(deliveryProjectId)
      .then((data) => {
        if (lease.isCurrent())
          setResult({ key, data, error: null, missing: false });
      })
      .catch((cause: unknown) => {
        if (!lease.isCurrent()) return;
        const missing = errorStatus(cause) === 404;
        setResult({
          key,
          data: null,
          error: missing ? null : LOAD_ERROR,
          missing,
        });
      });
  }, [active, deliveryProjectId, key, requests]);

  const current = result?.key === key ? result : null;

  async function start() {
    if (!active || !deliveryProjectId || starting) return;
    setStarting(true);
    setStartError(null);
    try {
      const outcome = await projectQaRunsRepository.start(deliveryProjectId);
      setResult({
        key,
        data: fromRun(outcome.run),
        error: null,
        missing: false,
      });
      setLastStart({
        key: projectKey,
        value: outcome.created ? 'created' : 'existing',
      });
    } catch (cause) {
      setStartError({
        key: projectKey,
        value: qaActionError(cause, START_ERROR),
      });
    } finally {
      setStarting(false);
    }
  }

  function applyRun(run: ProjectQaRun) {
    setResult((previous) => {
      if (!previous?.data || previous.key !== key) return previous;
      if (previous.data.run && previous.data.run.id !== run.id) return previous;
      return {
        ...previous,
        data: {
          ...previous.data,
          run,
          stale: run.stale,
          requirementsChanged: run.requirementsChanged,
        },
      };
    });
  }

  function refresh() {
    if (!active || !deliveryProjectId) return;
    const lease = requests.begin();
    const at = key;
    projectQaRunsRepository
      .current(deliveryProjectId)
      .then((data) => {
        if (lease.isCurrent())
          setResult({ key: at, data, error: null, missing: false });
      })
      .catch(() => {
        if (lease.isCurrent()) setNonce((value) => value + 1);
      });
  }

  return {
    status: viewStatus(active, current, starting),
    ...loadedView(current),
    startError: forProject(startError, projectKey),
    lastStart: forProject(lastStart, projectKey),
    start,
    applyRun,
    reload: () => setNonce((value) => value + 1),
    refresh,
  };
}
