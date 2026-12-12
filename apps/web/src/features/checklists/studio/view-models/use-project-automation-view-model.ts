'use client';

import { useRef, useState } from 'react';

import type { AppRole } from '@/shared/api/contracts';

import { projectQaRunsRepository } from '../../data/project-qa-runs-repository';
import {
  projectDispatchConfirmation,
  projectDispatchFailures,
  projectDispatchWarning,
  projectVerifySettledSince,
} from '../../model/playwright-tab-rules';
import type {
  ProjectDispatchResult,
  ProjectQaRun,
} from '../../model/project-run-types';
import {
  AUTOMATION_POLL_WINDOW_MS,
  dispatchBlockedReason,
  dispatchError,
  qaSignInHref,
  roleCanDispatch,
  type QaDispatchError,
} from '../../model/qa-automation-rules';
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

type Outcome =
  | { status: 'idle' | 'dispatching' }
  | { status: 'dispatched'; result: ProjectDispatchResult; at: number }
  | { status: 'failed'; error: QaDispatchError };

function publicStatus(outcome: Outcome, watching: boolean): QaAutomationStatus {
  if (outcome.status !== 'dispatched') return outcome.status;
  return watching ? 'watching' : 'dispatched';
}

function dispatchedAt(outcome: Outcome): number | null {
  return outcome.status === 'dispatched' && outcome.result.dispatched.length > 0
    ? outcome.at
    : null;
}

function offersDispatch(
  run: ProjectQaRun,
  appRole: AppRole | null | undefined,
): boolean {
  if (!roleCanDispatch(appRole)) return false;
  return run.status !== 'open' || run.permissions.canDispatch !== false;
}

export function useProjectAutomationViewModel(options: {
  deliveryProjectId: string;
  run: ProjectQaRun;
  appRole: AppRole | null | undefined;
  onRun: (run: ProjectQaRun) => void;
  projectId: string;
}): AutomationDispatchControls {
  const { deliveryProjectId, run, appRole, onRun, projectId } = options;
  const [outcome, setOutcome] = useState<Outcome>({ status: 'idle' });
  const [poll, setPoll] = useState<PollWindow | null>(null);
  const busy = useRef(false);
  const canDispatch = offersDispatch(run, appRole);
  const blockedReason = dispatchBlockedReason(run);
  const started = outcome.status === 'dispatched' ? outcome.result : null;
  const watched = started
    ? started.dispatched.map((entry) => entry.projectId)
    : [];

  useAutomationPoll({
    key: `${deliveryProjectId}|${run.id}`,
    poll,
    read: () => projectQaRunsRepository.get(deliveryProjectId, run.id),
    onValue: onRun,
    settled: (value, since) => projectVerifySettledSince(value, watched, since),
    onStop: () => setPoll(null),
  });

  async function dispatch() {
    if (!canDispatch || blockedReason || busy.current) return;
    busy.current = true;
    setOutcome({ status: 'dispatching' });
    try {
      const result = await projectQaRunsRepository.dispatchAutomation(
        deliveryProjectId,
        run.id,
      );
      const at = Date.now();
      setOutcome({ status: 'dispatched', result, at });
      if (result.dispatched.length > 0)
        setPoll({ since: at, until: at + AUTOMATION_POLL_WINDOW_MS });
    } catch (cause) {
      setOutcome({ status: 'failed', error: dispatchError(cause) });
    } finally {
      busy.current = false;
    }
  }

  return {
    status: publicStatus(outcome, poll !== null),
    canDispatch,
    blockedReason,
    confirmation: started ? projectDispatchConfirmation(started) : null,
    warning: started ? projectDispatchWarning(started) : null,
    failures: started ? projectDispatchFailures(started) : [],
    error: outcome.status === 'failed' ? outcome.error : null,
    signInHref: qaSignInHref(projectId),
    dispatch,
    dismiss: () =>
      setOutcome((current) =>
        current.status === 'failed' ? { status: 'idle' } : current,
      ),
    startedAt: dispatchedAt(outcome),
    refresh: () => {
      projectQaRunsRepository
        .get(deliveryProjectId, run.id)
        .then(onRun)
        .catch(() => undefined);
    },
  };
}
