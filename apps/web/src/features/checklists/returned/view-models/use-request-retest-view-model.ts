'use client';

import { useState } from 'react';

import { qaRunsRepository } from '../../data/qa-runs-repository';
import { qaActionError } from '../../model/qa-run-rules';
import type { QaActionError, QaRun } from '../../model/qa-run-types';

export interface RetestTarget {
  runId: string;
  itemId: string;
}

export interface RequestRetestViewModel {
  status: 'closed' | 'editing' | 'submitting';
  openKey: string | null;
  note: string;
  setNote: (value: string) => void;
  error: QaActionError | null;
  open: (target: RetestTarget) => void;
  cancel: () => void;
  submit: (target: RetestTarget) => Promise<void>;
}

const RETEST_ERROR =
  'The re-test could not be requested. Try again in a moment.';

export function retestKey(target: RetestTarget): string {
  return `${target.runId}:${target.itemId}`;
}

export function useRequestRetestViewModel(options: {
  projectId: string;
  onDone: (run: QaRun) => void;
}): RequestRetestViewModel {
  const { projectId, onDone } = options;
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<QaActionError | null>(null);

  function open(target: RetestTarget) {
    setOpenKey(retestKey(target));
    setNote('');
    setError(null);
  }

  async function submit(target: RetestTarget) {
    if (submitting) return;
    setOpenKey(retestKey(target));
    setSubmitting(true);
    setError(null);
    try {
      const run = await qaRunsRepository.requestRetest(
        projectId,
        target.runId,
        target.itemId,
        note.trim() || null,
      );
      setOpenKey(null);
      setNote('');
      onDone(run);
    } catch (cause) {
      setError(qaActionError(cause, RETEST_ERROR));
    } finally {
      setSubmitting(false);
    }
  }

  function formStatus(): RequestRetestViewModel['status'] {
    if (submitting) return 'submitting';
    return openKey ? 'editing' : 'closed';
  }

  return {
    status: formStatus(),
    openKey,
    note,
    setNote,
    error,
    open,
    cancel: () => {
      if (submitting) return;
      setOpenKey(null);
      setError(null);
    },
    submit,
  };
}
