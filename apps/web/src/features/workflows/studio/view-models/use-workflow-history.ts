'use client';

import { useCallback, useEffect, useState } from 'react';

import { getWorkflowHistory } from '@/features/workflows/studio/data/workflows-api';
import type { WorkflowHistoryItem } from '@/shared/api/contracts';

export function useWorkflowHistory(
  setStatusMessage: (message: string) => void,
) {
  const [history, setHistory] = useState<WorkflowHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const readHistory = useCallback(
    (silent: boolean): Promise<void> =>
      getWorkflowHistory(25)
        .then(
          (response) => {
            setHistory(response.items);
            setHistoryError(null);
          },
          () => {
            setHistoryError('Workflow history is temporarily unavailable.');
            if (!silent) {
              setStatusMessage('Workflow history is temporarily unavailable.');
            }
          },
        )
        .finally(() => {
          if (!silent) {
            setLoadingHistory(false);
          }
        }),
    [setStatusMessage],
  );

  useEffect(() => {
    void readHistory(false);
  }, [readHistory]);

  const loadHistory = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoadingHistory(true);
      }
      await readHistory(silent);
    },
    [readHistory],
  );

  return {
    history,
    loadHistory,
    loadingHistory,
    error: historyError,
  };
}

export type WorkflowHistoryState = ReturnType<typeof useWorkflowHistory>;
