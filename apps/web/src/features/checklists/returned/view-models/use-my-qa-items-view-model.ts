'use client';

import { useEffect, useState } from 'react';

import { qaRunsRepository } from '../../data/qa-runs-repository';
import type { ChecklistsStatus } from '../../model/checklist-types';
import {
  applyRunToMyItems,
  myItemsFromReturned,
  normalizeMyQaItems,
} from '../../model/qa-my-items-rules';
import type { QaMyItemsResponse, QaRun } from '../../model/qa-run-types';
import { errorStatus } from '../../model/wire-readers';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface MyQaItemsViewModel {
  status: ChecklistsStatus;
  error: string | null;
  data: QaMyItemsResponse;
  reload: () => void;
  applyRun: (run: QaRun) => void;
}

interface LoadResult {
  key: string;
  data: QaMyItemsResponse | null;
  error: string | null;
}

const LOAD_ERROR = 'Your QA items could not be loaded. Try again in a moment.';
const EMPTY: QaMyItemsResponse = { returned: [], developerItems: [] };

function loadStatus(result: LoadResult | null): ChecklistsStatus {
  if (!result) return 'loading';
  return result.error ? 'error' : 'ready';
}

async function loadMyItems(projectId: string): Promise<QaMyItemsResponse> {
  try {
    return normalizeMyQaItems(await qaRunsRepository.myItems(projectId));
  } catch (cause) {
    if (errorStatus(cause) !== 404) throw cause;
    return myItemsFromReturned(await qaRunsRepository.returnedItems(projectId));
  }
}

export function useMyQaItemsViewModel(options: {
  projectId: string;
  enabled: boolean;
}): MyQaItemsViewModel {
  const { projectId, enabled } = options;
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<LoadResult | null>(null);
  const requests = useLatestRequestSequence();
  const key = projectId;

  useEffect(() => {
    if (!enabled || !projectId) return;
    const lease = requests.begin();
    loadMyItems(projectId)
      .then((data) => {
        if (lease.isCurrent()) setResult({ key, data, error: null });
      })
      .catch(() => {
        if (lease.isCurrent())
          setResult({ key, data: null, error: LOAD_ERROR });
      });
  }, [enabled, projectId, key, nonce, requests]);

  const current = result?.key === key ? result : null;

  return {
    status: loadStatus(current),
    error: current?.error ?? null,
    data: current?.data ?? EMPTY,
    reload: () => setNonce((value) => value + 1),
    applyRun: (run) =>
      setResult((previous) =>
        previous?.data
          ? { ...previous, data: applyRunToMyItems(previous.data, run) }
          : previous,
      ),
  };
}
