'use client';

import { useState } from 'react';
import { useCapabilities } from '@/features/capabilities/current';

import type { AppRole } from '@/shared/api/contracts';

import { iterationsRepository } from '../../data/iterations-repository';
import {
  ITERATION_GOAL_MAX,
  iterationGoalError,
  iterationNextStep,
  nextIterationVersion,
  revisionOptions,
  startErrorRefreshesOnClose,
  startIterationDescription,
  startIterationErrorMessage,
  startIterationInput,
  startIterationLabel,
  versionNumberText,
  type RevisionOption,
} from '../../model/iteration-start-rules';
import type {
  CurrentIteration,
  IterationNextStep,
  IterationVersion,
  RevisionType,
  StartedIteration,
} from '../../model/iteration-types';
import { announceIterationChanged } from './iteration-epoch';

export interface StartIterationViewModel {
  step: IterationNextStep;
  label: string;
  description: string;
  open: boolean;
  goal: string;
  goalMax: number;
  goalError: string | null;
  revisionType: RevisionType;
  revisionOptions: RevisionOption[];
  submitting: boolean;
  error: string | null;
  openDialog: () => void;
  close: () => void;
  setGoal: (goal: string) => void;
  setRevisionType: (revisionType: RevisionType) => void;
  submit: () => Promise<void>;
}

interface DialogState {
  goal: string;
  revisionType: RevisionType;
  error: string | null;
  refreshOnClose: boolean;
}

const CLOSED: DialogState = {
  goal: '',
  revisionType: 'minor',
  error: null,
  refreshOnClose: false,
};

function startCopy(
  nextNumber: number,
  previous: IterationVersion | null,
  revision: RevisionType,
) {
  if (!previous) {
    return {
      label: startIterationLabel(nextNumber),
      description: startIterationDescription(nextNumber),
    };
  }
  const next = versionNumberText(nextIterationVersion(previous, revision));
  return {
    label: startIterationLabel(next),
    description: startIterationDescription(nextNumber, {
      previous: `Version ${versionNumberText(previous)}`,
      next: `Version ${next}`,
    }),
  };
}

function dialogView(
  step: IterationNextStep,
  state: DialogState,
  previous: IterationVersion | null,
) {
  const copy =
    step.kind === 'start'
      ? startCopy(step.nextNumber, previous, state.revisionType)
      : null;
  return {
    step,
    label: copy?.label ?? '',
    description: copy?.description ?? '',
    goal: state.goal,
    goalMax: ITERATION_GOAL_MAX,
    goalError: iterationGoalError(state.goal),
    revisionType: state.revisionType,
    revisionOptions: previous ? revisionOptions(previous) : [],
    error: state.error,
  };
}

export function useStartIterationViewModel(options: {
  deliveryProjectId: string;
  current: CurrentIteration | null;
  appRole: AppRole | null | undefined;
  onStarted?: (started: StartedIteration) => void;
}): StartIterationViewModel {
  const { deliveryProjectId, current, appRole, onStarted } = options;
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { releaseGovernanceEnabled } = useCapabilities();
  const step = iterationNextStep(
    current,
    releaseGovernanceEnabled ? appRole : null,
  );
  const previousVersion = current?.iteration.version ?? null;
  const view = dialogView(step, dialog ?? CLOSED, previousVersion);

  function update(change: (state: DialogState) => DialogState) {
    setDialog((state) => (state ? change(state) : state));
  }

  function close() {
    if (submitting) return;
    if (dialog?.refreshOnClose) announceIterationChanged(deliveryProjectId);
    setDialog(null);
  }

  async function submit() {
    if (!dialog || submitting || step.kind !== 'start' || view.goalError)
      return;
    const input = startIterationInput(
      dialog.goal,
      previousVersion ? dialog.revisionType : undefined,
    );
    setSubmitting(true);
    update((state) => ({ ...state, error: null }));
    try {
      const started = await iterationsRepository.start(
        deliveryProjectId,
        input,
      );
      setDialog(null);
      announceIterationChanged(deliveryProjectId);
      onStarted?.(started);
    } catch (cause) {
      const refreshOnClose = startErrorRefreshesOnClose(cause);
      update((state) => ({
        ...state,
        error: startIterationErrorMessage(cause),
        refreshOnClose,
      }));
    } finally {
      setSubmitting(false);
    }
  }

  return {
    ...view,
    open: dialog !== null && step.kind === 'start',
    submitting,
    openDialog: () => {
      if (step.kind === 'start' && !dialog) setDialog(CLOSED);
    },
    close,
    setGoal: (goal) => update((state) => ({ ...state, goal })),
    setRevisionType: (revisionType) =>
      update((state) => ({ ...state, revisionType })),
    submit,
  };
}
