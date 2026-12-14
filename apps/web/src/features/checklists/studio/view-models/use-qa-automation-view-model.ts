'use client';

import { useRef, useState } from 'react';

import type { AppRole } from '@/shared/api/contracts';

import { qaRunsRepository } from '../../data/qa-runs-repository';
import {
  AUTOMATION_POLL_WINDOW_MS,
  dispatchBlockedReason,
  dispatchConfirmation,
  dispatchError,
  dispatchMovedWarning,
  hasStageResults,
  normalizeDispatch,
  normalizeRunAutomation,
  qaSignInHref,
  roleCanDispatch,
  verifySettledSince,
  type QaDispatchError,
} from '../../model/qa-automation-rules';
import type {
  QaAutomationDispatch,
  QaRunAutomationResult,
} from '../../model/qa-automation-types';
import type { QaRun } from '../../model/qa-run-types';
import { useAutomationPoll, type PollWindow } from './use-automation-poll';

export type QaAutomationStatus =
  'idle' | 'dispatching' | 'watching' | 'dispatched' | 'failed';

export interface AutomationDispatchControls {
  status: QaAutomationStatus;
  canDispatch: boolean;
  blockedReason: string | null;
  confirmation: string | null;
  warning: string | null;
  failures: string[];
  error: QaDispatchError | null;
  signInHref: string;
  dispatch: () => Promise<void>;
  dismiss: () => void;
  startedAt: number | null;
  refresh: () => void;
}

export interface QaAutomationViewModel extends AutomationDispatchControls {
  automation: QaRunAutomationResult;
  hasResults: boolean;
}

type Outcome =
  | { status: 'idle' | 'dispatching' }
  | { status: 'dispatched'; dispatch: QaAutomationDispatch; at: number }
  | { status: 'failed'; error: QaDispatchError };

function dispatchedAt(outcome: Outcome): number | null {
  return outcome.status === 'dispatched' ? outcome.at : null;
}

function publicStatus(outcome: Outcome, watching: boolean): QaAutomationStatus {
  if (outcome.status !== 'dispatched') return outcome.status;
  return watching ? 'watching' : 'dispatched';
}

export function useQaAutomationViewModel(options: {
  projectId: string;
  run: QaRun;
  appRole: AppRole | null | undefined;
  onRun: (run: QaRun) => void;
}): QaAutomationViewModel {
  const { projectId, run, appRole, onRun } = options;
  const [outcome, setOutcome] = useState<Outcome>({ status: 'idle' });
  const [poll, setPoll] = useState<PollWindow | null>(null);
  const busy = useRef(false);
  const automation = normalizeRunAutomation(run.automation);
  const canDispatch = roleCanDispatch(appRole);
  const blockedReason = dispatchBlockedReason(run);

  useAutomationPoll({
    key: `${projectId}|${run.id}`,
    poll,
    read: () => qaRunsRepository.get(projectId, run.id),
    onValue: onRun,
    settled: (value, since) =>
      verifySettledSince(normalizeRunAutomation(value.automation), since),
    onStop: () => setPoll(null),
  });

  async function dispatch() {
    if (!canDispatch || blockedReason || busy.current) return;
    busy.current = true;
    setOutcome({ status: 'dispatching' });
    try {
      const started = normalizeDispatch(
        await qaRunsRepository.dispatchAutomation(projectId, run.id),
      );
      const at = Date.now();
      setOutcome({ status: 'dispatched', dispatch: started, at });
      setPoll({ since: at, until: at + AUTOMATION_POLL_WINDOW_MS });
    } catch (cause) {
      setOutcome({ status: 'failed', error: dispatchError(cause) });
    } finally {
      busy.current = false;
    }
  }

  const started = outcome.status === 'dispatched' ? outcome.dispatch : null;

  return {
    status: publicStatus(outcome, poll !== null),
    automation,
    hasResults: hasStageResults(automation),
    canDispatch,
    blockedReason,
    confirmation: started ? dispatchConfirmation(started, run) : null,
    warning: started ? dispatchMovedWarning(started, run) : null,
    failures: [],
    error: outcome.status === 'failed' ? outcome.error : null,
    signInHref: qaSignInHref(projectId),
    dispatch,
    dismiss: () =>
      setOutcome((current) =>
        current.status === 'failed' ? { status: 'idle' } : current,
      ),
    startedAt: dispatchedAt(outcome),
    refresh: () => {
      qaRunsRepository
        .get(projectId, run.id)
        .then(onRun)
        .catch(() => undefined);
    },
  };
}
