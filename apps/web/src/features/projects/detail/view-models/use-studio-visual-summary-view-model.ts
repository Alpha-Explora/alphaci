'use client';

import { useEffect, useState } from 'react';

import { getProjectVisualChecks } from '../data/project-visual-api';
import type {
  VisualBranch,
  VisualChecksResponse,
} from '../model/visual-check-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface StudioVisualSummaryViewModel {
  status: 'loading' | 'ready' | 'error';
  checks: VisualChecksResponse | null;
}

export function useStudioVisualSummaryViewModel(options: {
  projectId: string;
  branch: VisualBranch;
}): StudioVisualSummaryViewModel {
  const { projectId, branch } = options;
  const [result, setResult] = useState<{
    key: string;
    value: StudioVisualSummaryViewModel;
  } | null>(null);
  const requests = useLatestRequestSequence();
  const key = `${projectId}|${branch}`;

  useEffect(() => {
    const lease = requests.begin();
    getProjectVisualChecks(projectId, branch, null)
      .then((checks) => {
        if (lease.isCurrent())
          setResult({ key, value: { status: 'ready', checks } });
      })
      .catch(() => {
        if (lease.isCurrent())
          setResult({ key, value: { status: 'error', checks: null } });
      });
  }, [projectId, branch, key, requests]);

  return result?.key === key
    ? result.value
    : { status: 'loading', checks: null };
}
