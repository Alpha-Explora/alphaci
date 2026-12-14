'use client';

import { useEffect, useState } from 'react';

import { projectsRepository } from '../../data/projects-repository';
import type {
  ProjectPreviewsResponse,
  ProjectStatus,
} from '../../model/projects-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface BranchPreviewsViewModel {
  previews: ProjectPreviewsResponse | null;
  status: ProjectStatus;
  error: string | null;
  reload: () => void;
}

export function useBranchPreviewsViewModel(options: {
  projectId: string;
  enabled: boolean;
}): BranchPreviewsViewModel {
  const { projectId, enabled } = options;

  const [previews, setPreviews] = useState<ProjectPreviewsResponse | null>(
    null,
  );
  const [status, setStatus] = useState<ProjectStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const requests = useLatestRequestSequence();

  useEffect(() => {
    if (!enabled || !projectId) return;

    const lease = requests.begin();

    projectsRepository
      .previews(projectId)
      .then((response) => {
        if (!lease.isCurrent()) return;
        setPreviews(response);
        setError(null);
        setStatus('ready');
      })
      .catch(() => {
        if (!lease.isCurrent()) return;
        setError('Could not load branch previews. Please retry.');
        setStatus('error');
      });

    return () => lease.cancel();
  }, [projectId, enabled, nonce, requests]);

  return {
    previews,
    status,
    error,
    reload: () => {
      setStatus('loading');
      setNonce((n) => n + 1);
    },
  };
}
