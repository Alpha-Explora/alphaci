'use client';

import { useEffect, useState } from 'react';

import { projectQaRunsRepository } from '../../data/project-qa-runs-repository';
import { useIterationEpoch } from '../../iteration';
import {
  applyItemToMyItems,
  EMPTY_PROJECT_MY_ITEMS,
} from '../../model/project-run-rules';
import type { ProjectMyItems } from '../../model/project-run-types';
import type { RequirementItem } from '../../model/requirement-types';
import { errorStatus } from '../../model/wire-readers';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type ProjectMyItemsStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ProjectMyItemsViewModel {
  status: ProjectMyItemsStatus;
  error: string | null;
  data: ProjectMyItems;
  reload: () => void;
  applyItem: (item: RequirementItem) => void;
}

interface LoadResult {
  key: string;
  data: ProjectMyItems | null;
  error: string | null;
}

const LOAD_ERROR =
  "The Project's progress could not be loaded. Try again in a moment.";
const MISSING_ERROR =
  'This Project could not be found, or you are no longer in its team.';

function loadStatus(
  active: boolean,
  result: LoadResult | null,
): ProjectMyItemsStatus {
  if (!active) return 'idle';
  if (!result) return 'loading';
  return result.error ? 'error' : 'ready';
}

export function useProjectMyItemsViewModel(options: {
  deliveryProjectId: string | null;
  enabled: boolean;
}): ProjectMyItemsViewModel {
  const { deliveryProjectId, enabled } = options;
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<LoadResult | null>(null);
  const requests = useLatestRequestSequence();
  const active = enabled && Boolean(deliveryProjectId);
  const key = deliveryProjectId ?? '';
  const epoch = useIterationEpoch(deliveryProjectId);

  useEffect(() => {
    if (!active || !deliveryProjectId) return;
    const lease = requests.begin();
    projectQaRunsRepository
      .myItems(deliveryProjectId)
      .then((data) => {
        if (lease.isCurrent()) setResult({ key, data, error: null });
      })
      .catch((cause: unknown) => {
        if (!lease.isCurrent()) return;
        setResult({
          key,
          data: null,
          error: errorStatus(cause) === 404 ? MISSING_ERROR : LOAD_ERROR,
        });
      });
  }, [active, deliveryProjectId, key, nonce, epoch, requests]);

  const current = result?.key === key ? result : null;

  return {
    status: loadStatus(active, current),
    error: current?.error ?? null,
    data: current?.data ?? EMPTY_PROJECT_MY_ITEMS,
    reload: () => setNonce((value) => value + 1),
    applyItem: (item) => {
      setResult((previous) =>
        previous?.data
          ? { ...previous, data: applyItemToMyItems(previous.data, item) }
          : previous,
      );
      setNonce((value) => value + 1);
    },
  };
}
