'use client';

import { useState } from 'react';
import { useCapabilities } from '@/features/capabilities/current';

import { projectQaRunsRepository } from '../../data/project-qa-runs-repository';
import type {
  ProjectQaRun,
  ProjectQaRunItem,
} from '../../model/project-run-types';
import { qaActionError } from '../../model/qa-run-rules';
import type { QaActionError, QaDefectSeverity } from '../../model/qa-run-types';

export interface PoFailDraft {
  itemId: string;
  notes: string;
  severity: QaDefectSeverity;
}

export interface PoAcceptanceViewModel {
  canAccept: boolean;
  busyItemId: string | null;
  failing: PoFailDraft | null;
  failError: string | null;
  error: (QaActionError & { itemId: string }) | null;
  pass: (item: ProjectQaRunItem) => Promise<void>;
  openFail: (item: ProjectQaRunItem) => void;
  updateFail: (patch: Partial<Pick<PoFailDraft, 'notes' | 'severity'>>) => void;
  cancelFail: () => void;
  submitFail: (item: ProjectQaRunItem) => Promise<void>;
  dismissError: () => void;
}

const WRITE_ERROR = 'Your decision could not be saved. Try again in a moment.';
export const PO_FAIL_NOTES_REQUIRED =
  'Say what is wrong, so the Developers know what to fix.';

export function usePoAcceptanceViewModel(options: {
  deliveryProjectId: string;
  run: ProjectQaRun;
  canAccept: boolean;
  onRun: (run: ProjectQaRun) => void;
  onReload: () => void;
  onChanged?: () => void;
}): PoAcceptanceViewModel {
  const {
    deliveryProjectId,
    run,
    canAccept: permittedByRun,
    onRun,
    onReload,
    onChanged,
  } = options;
  const { releaseGovernanceEnabled } = useCapabilities();
  const canAccept = permittedByRun && releaseGovernanceEnabled;
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [failing, setFailing] = useState<PoFailDraft | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<
    (QaActionError & { itemId: string }) | null
  >(null);

  async function decide(
    item: ProjectQaRunItem,
    input: {
      decision: 'passed' | 'failed';
      notes?: string;
      defectSeverity?: QaDefectSeverity;
    },
  ): Promise<boolean> {
    if (!canAccept || busyItemId || item.rowVersion === null) return false;
    setBusyItemId(item.id);
    setError(null);
    try {
      const saved = await projectQaRunsRepository.acceptItem(
        deliveryProjectId,
        run.id,
        item.id,
        {
          ...input,
          expectedRowVersion: item.rowVersion,
        },
      );
      if (saved) onRun(saved);
      else onReload();
      onChanged?.();
      return true;
    } catch (cause) {
      setError({ itemId: item.id, ...qaActionError(cause, WRITE_ERROR) });
      return false;
    } finally {
      setBusyItemId(null);
    }
  }

  function closeFail() {
    setFailing(null);
    setAttempted(false);
  }

  return {
    canAccept,
    busyItemId,
    failing,
    failError:
      attempted && failing && !failing.notes.trim()
        ? PO_FAIL_NOTES_REQUIRED
        : null,
    error,
    pass: async (item) => {
      await decide(item, { decision: 'passed' });
    },
    openFail: (item) => {
      setFailing({
        itemId: item.id,
        notes: '',
        severity: item.defectSeverity ?? 'major',
      });
      setAttempted(false);
      setError(null);
    },
    updateFail: (patch) =>
      setFailing((current) => (current ? { ...current, ...patch } : current)),
    cancelFail: closeFail,
    submitFail: async (item) => {
      if (!failing || failing.itemId !== item.id) return;
      setAttempted(true);
      const notes = failing.notes.trim();
      if (!notes) return;
      if (
        await decide(item, {
          decision: 'failed',
          notes,
          defectSeverity: failing.severity,
        })
      )
        closeFail();
    },
    dismissError: () => setError(null),
  };
}
