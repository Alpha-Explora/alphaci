'use client';

import { useState } from 'react';

import { qaRunsRepository } from '../../data/qa-runs-repository';
import { isSignedOff, qaActionError } from '../../model/qa-run-rules';
import type { QaActionError, QaRun } from '../../model/qa-run-types';

export interface QaReopenViewModel {
  status: 'idle' | 'reopening';
  canReopen: boolean;
  confirming: boolean;
  error: QaActionError | null;
  ask: () => void;
  cancel: () => void;
  reopen: () => Promise<void>;
}

const REOPEN_ERROR = 'The run could not be reopened. Try again in a moment.';

export function useReopenRunViewModel(options: {
  canReopen: boolean;
  send: () => Promise<void>;
}): QaReopenViewModel {
  const { canReopen, send } = options;
  const [reopening, setReopening] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<QaActionError | null>(null);

  async function reopen() {
    if (!canReopen || reopening) return;
    setReopening(true);
    setError(null);
    try {
      await send();
      setConfirming(false);
    } catch (cause) {
      setError(qaActionError(cause, REOPEN_ERROR));
    } finally {
      setReopening(false);
    }
  }

  return {
    status: reopening ? 'reopening' : 'idle',
    canReopen,
    confirming: canReopen && confirming,
    error,
    ask: () => {
      if (!canReopen || reopening) return;
      setError(null);
      setConfirming(true);
    },
    cancel: () => {
      if (reopening) return;
      setConfirming(false);
      setError(null);
    },
    reopen,
  };
}

export function useQaReopenViewModel(options: {
  projectId: string;
  run: QaRun;
  onRun: (run: QaRun) => void;
}): QaReopenViewModel {
  const { projectId, run, onRun } = options;
  return useReopenRunViewModel({
    canReopen: run.permissions.canReopen && isSignedOff(run),
    send: async () => onRun(await qaRunsRepository.reopen(projectId, run.id)),
  });
}
