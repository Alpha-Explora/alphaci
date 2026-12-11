'use client';

import { useEffect, useState } from 'react';

import { qaRunsRepository } from '../../data/qa-runs-repository';
import { lockLegacyRun, qaActionError } from '../../model/qa-run-rules';
import type {
  QaActionError,
  QaCommitSource,
  QaCurrentRunResponse,
  QaRun,
} from '../../model/qa-run-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type QaRunViewStatus =
  'idle' | 'loading' | 'error' | 'ready' | 'starting';

export interface QaRunViewModel {
  status: QaRunViewStatus;
  error: string | null;
  commitSha: string | null;
  commitSource: QaCommitSource | null;
  run: QaRun | null;
  startError: QaActionError | null;
  start: () => Promise<void>;
  applyRun: (run: QaRun) => void;
  reload: () => void;
}

interface LoadResult {
  key: string;
  data: QaCurrentRunResponse | null;
  error: string | null;
}

const LOAD_ERROR =
  'The QA run for this branch could not be loaded. Try again in a moment.';
const START_ERROR = 'The QA run could not be started. Try again in a moment.';

function viewStatus(
  lookupReady: boolean,
  current: LoadResult | null,
  starting: boolean,
): QaRunViewStatus {
  if (!lookupReady) return 'idle';
  if (starting) return 'starting';
  if (!current) return 'loading';
  return current.error ? 'error' : 'ready';
}

function loadedCommit(data: QaCurrentRunResponse | null): {
  commitSha: string | null;
  commitSource: QaCommitSource | null;
} {
  if (!data) return { commitSha: null, commitSource: null };
  return {
    commitSha: data.commitSha ?? data.run?.commitSha ?? null,
    commitSource: data.commitSource ?? data.run?.commitSource ?? null,
  };
}

function loadedView(current: LoadResult | null) {
  const data = current?.data ?? null;
  return {
    error: current?.error ?? null,
    ...loadedCommit(data),
    run: data?.run ? lockLegacyRun(data.run) : null,
  };
}

export function useQaRunViewModel(options: {
  projectId: string;
  branch: string | null;
  checklistId: string | null;
  enabled: boolean;
}): QaRunViewModel {
  const { projectId, branch, checklistId, enabled } = options;
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<LoadResult | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<{
    key: string;
    error: QaActionError;
  } | null>(null);
  const requests = useLatestRequestSequence();
  const lookupReady = enabled && Boolean(projectId && branch && checklistId);
  const lookupKey = `${projectId}|${branch ?? ''}|${checklistId ?? ''}`;
  const key = `${lookupKey}|${String(nonce)}`;

  useEffect(() => {
    if (!lookupReady || !branch || !checklistId) return;
    const lease = requests.begin();
    qaRunsRepository
      .current(projectId, { branch, checklistId })
      .then((data) => {
        if (lease.isCurrent()) setResult({ key, data, error: null });
      })
      .catch(() => {
        if (lease.isCurrent())
          setResult({ key, data: null, error: LOAD_ERROR });
      });
  }, [lookupReady, projectId, branch, checklistId, key, requests]);

  const current = result?.key === key ? result : null;
  const loaded = loadedView(current);

  async function start() {
    if (!lookupReady || !branch || !checklistId || starting) return;
    const startKey = lookupKey;
    setStarting(true);
    setStartError(null);
    try {
      const run = await qaRunsRepository.create(projectId, {
        checklistId,
        branch,
      });
      setResult({
        key,
        error: null,
        data: { commitSha: run.commitSha, commitSource: run.commitSource, run },
      });
    } catch (cause) {
      setStartError({
        key: startKey,
        error: qaActionError(cause, START_ERROR),
      });
    } finally {
      setStarting(false);
    }
  }

  function applyRun(run: QaRun) {
    setResult((previous) => {
      if (!previous?.data || previous.key !== key) return previous;
      if (previous.data.run && previous.data.run.id !== run.id) return previous;
      return { ...previous, data: { ...previous.data, run } };
    });
  }

  return {
    status: viewStatus(lookupReady, current, starting),
    ...loaded,
    startError: startError?.key === lookupKey ? startError.error : null,
    start,
    applyRun,
    reload: () => setNonce((value) => value + 1),
  };
}
