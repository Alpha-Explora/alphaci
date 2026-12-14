'use client';

import { useState } from 'react';

import { qaRunsRepository } from '../../data/qa-runs-repository';
import {
  defaultVerdict,
  isSignedOff,
  qaActionError,
  signoffEligibility,
  signoffBlockedReason,
  signoffError,
  signoffPayload,
  type SignoffItems,
  type VerdictEligibility,
} from '../../model/qa-run-rules';
import type {
  QaActionError,
  QaRun,
  QaSignoffInput,
  QaVerdict,
} from '../../model/qa-run-types';

export type QaSignoffStatus = 'closed' | 'editing' | 'submitting';

export interface QaSignoffViewModel {
  status: QaSignoffStatus;
  canSignOff: boolean;
  blockedReason: string | null;
  eligibility: VerdictEligibility[];
  verdict: QaVerdict;
  setVerdict: (verdict: QaVerdict) => void;
  summary: string;
  setSummary: (value: string) => void;
  conditions: string;
  setConditions: (value: string) => void;
  validationError: string | null;
  error: QaActionError | null;
  openDialog: () => void;
  closeDialog: () => void;
  submit: () => Promise<void>;
}

const SIGNOFF_ERROR = 'The run could not be signed off. Try again in a moment.';

export function useSignoffViewModel(options: {
  canSignOff: boolean;
  run: SignoffItems;
  send: (input: QaSignoffInput) => Promise<void>;
}): QaSignoffViewModel {
  const { canSignOff, run, send } = options;
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verdict, setVerdict] = useState<QaVerdict>('REJECTED');
  const [summary, setSummary] = useState('');
  const [conditions, setConditions] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<QaActionError | null>(null);
  const blockedReason = signoffBlockedReason(run);

  function openDialog() {
    if (!canSignOff || blockedReason) return;
    setVerdict(defaultVerdict(run));
    setSummary('');
    setConditions('');
    setAttempted(false);
    setError(null);
    setOpen(true);
  }

  function chooseVerdict(next: QaVerdict) {
    setVerdict(next);
    setError(null);
  }

  async function submit() {
    if (!canSignOff || submitting) return;
    setAttempted(true);
    if (signoffError(run, verdict, conditions)) return;
    setSubmitting(true);
    setError(null);
    try {
      await send(signoffPayload(verdict, summary, conditions));
      setOpen(false);
    } catch (cause) {
      setError(qaActionError(cause, SIGNOFF_ERROR));
    } finally {
      setSubmitting(false);
    }
  }

  function dialogStatus(): QaSignoffStatus {
    if (!open) return 'closed';
    return submitting ? 'submitting' : 'editing';
  }

  return {
    status: dialogStatus(),
    canSignOff,
    blockedReason,
    eligibility: signoffEligibility(run),
    verdict,
    setVerdict: chooseVerdict,
    summary,
    setSummary,
    conditions,
    setConditions,
    validationError: attempted ? signoffError(run, verdict, conditions) : null,
    error,
    openDialog,
    closeDialog: () => {
      if (!submitting) setOpen(false);
    },
    submit,
  };
}

export function useQaSignoffViewModel(options: {
  projectId: string;
  run: QaRun;
  onRun: (run: QaRun) => void;
}): QaSignoffViewModel {
  const { projectId, run, onRun } = options;
  return useSignoffViewModel({
    canSignOff: run.permissions.canSignOff && !isSignedOff(run),
    run,
    send: async (input) =>
      onRun(await qaRunsRepository.signoff(projectId, run.id, input)),
  });
}
