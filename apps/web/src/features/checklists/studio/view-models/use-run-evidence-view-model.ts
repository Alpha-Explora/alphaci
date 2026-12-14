'use client';

import { useEffect, useState } from 'react';

import { qaAttachmentsRepository } from '../../data/qa-attachments-repository';
import { isRunLocked } from '../../model/project-run-rules';
import type { ProjectQaRun } from '../../model/project-run-types';
import {
  anyUrlExpired,
  attachmentErrorMessage,
  attachmentsByItem,
  canAddEvidence,
  showsEvidence,
} from '../../model/qa-attachment-rules';
import type { QaAttachment } from '../../model/qa-attachment-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type RunEvidenceStatus = 'hidden' | 'loading' | 'ready' | 'error';

export interface RunEvidenceViewModel {
  status: RunEvidenceStatus;
  error: string | null;
  deliveryProjectId: string;
  runId: string;
  canAdd: boolean;
  open: boolean;
  forItem: (itemId: string) => QaAttachment[] | undefined;
  reload: () => void;
  refreshIfExpired: () => void;
  added: (attachment: QaAttachment) => void;
  removed: (attachmentId: string) => void;
}

interface ListState {
  status: Exclude<RunEvidenceStatus, 'hidden'>;
  list: QaAttachment[] | null;
  error: string | null;
}

const LOAD_ERROR =
  'The screenshots could not be loaded. Try again in a moment.';

function runMayHaveEvidence(run: ProjectQaRun): boolean {
  return (
    showsEvidence(run) && run.items.some((item) => item.attachmentCount !== 0)
  );
}

export function useRunEvidenceViewModel(options: {
  deliveryProjectId: string;
  run: ProjectQaRun;
}): RunEvidenceViewModel {
  const { deliveryProjectId, run } = options;
  const visible = showsEvidence(run);
  const shouldLoad = runMayHaveEvidence(run);
  const [state, setState] = useState<ListState>(() =>
    shouldLoad
      ? { status: 'loading', list: null, error: null }
      : { status: 'ready', list: [], error: null },
  );
  const [attempt, setAttempt] = useState(0);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    if (!shouldLoad && attempt === 0) return;
    const lease = requests.begin();
    qaAttachmentsRepository.listForRun(deliveryProjectId, run.id).then(
      (list) => {
        if (lease.isCurrent()) setState({ status: 'ready', list, error: null });
      },
      (cause: unknown) => {
        if (!lease.isCurrent()) return;
        setState((previous) => ({
          ...previous,
          status: 'error',
          error: attachmentErrorMessage(cause, LOAD_ERROR),
        }));
      },
    );
  }, [deliveryProjectId, run.id, shouldLoad, attempt, requests]);

  const byItem = state.list ? attachmentsByItem(state.list) : null;

  function reload() {
    setState((previous) => ({ ...previous, status: 'loading', error: null }));
    setAttempt((value) => value + 1);
  }

  return {
    status: visible ? state.status : 'hidden',
    error: visible ? state.error : null,
    deliveryProjectId,
    runId: run.id,
    canAdd: canAddEvidence(run),
    open: run.status === 'open' && !isRunLocked(run),
    forItem: (itemId) => (byItem ? (byItem[itemId] ?? []) : undefined),
    reload,
    refreshIfExpired: () => {
      if (state.status !== 'loading' && state.list && anyUrlExpired(state.list))
        reload();
    },
    added: (attachment) =>
      setState((previous) => ({
        ...previous,
        list: [...(previous.list ?? []), attachment],
      })),
    removed: (attachmentId) =>
      setState((previous) => ({
        ...previous,
        list: previous.list
          ? previous.list.filter((entry) => entry.id !== attachmentId)
          : previous.list,
      })),
  };
}
