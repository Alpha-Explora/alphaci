'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { runsRepository } from '../../data/runs-repository';
import {
  groupRunsByProject,
  summarizeRuns,
  toUserError,
} from '../../model/runs-rules';
import type {
  ProjectRunGroup,
  RunGroup,
  RunsStatus,
  RunsSummary,
} from '../../model/runs-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface RunsListViewModel {
  repoFullName: string | undefined;
  visibleRepoName: string | undefined;
  runs: RunGroup[];
  grouped: ProjectRunGroup[];
  summary: RunsSummary;
  status: RunsStatus;
  error: string | null;
  isCollapsed: (repoFullName: string) => boolean;
  toggleRepo: (repoFullName: string) => void;
  reload: () => void;
}

export function useRunsListViewModel(options: {
  guest: boolean;
}): RunsListViewModel {
  const { guest } = options;
  const searchParams = useSearchParams();
  const repoFullName = searchParams.get('repoFullName') ?? undefined;

  const [runs, setRuns] = useState<RunGroup[]>([]);
  const [fetchStatus, setFetchStatus] = useState<RunsStatus>('loading');
  const [error, setError] = useState<string | null>(null);

  const [expandedRepos, setExpandedRepos] = useState<ReadonlySet<string>>(
    new Set(),
  );

  const requests = useLatestRequestSequence();
  const [reloadNonce, setReloadNonce] = useState(0);

  const grouped = useMemo(() => groupRunsByProject(runs), [runs]);
  const summary = useMemo(() => summarizeRuns(runs), [runs]);

  useEffect(() => {
    if (guest) return;

    const lease = requests.begin();

    runsRepository
      .list(repoFullName)
      .then((loaded) => {
        if (!lease.isCurrent()) return;
        setRuns(loaded);
        setError(null);
        setFetchStatus('ready');
      })
      .catch((err: unknown) => {
        if (!lease.isCurrent()) return;
        setError(toUserError(err));
        setFetchStatus('error');
      });

    return () => lease.cancel();
  }, [repoFullName, guest, reloadNonce, requests]);

  const toggleRepo = useCallback((repo: string) => {
    setExpandedRepos((prev) => {
      const next = new Set(prev);
      if (next.has(repo)) {
        next.delete(repo);
      } else {
        next.add(repo);
      }
      return next;
    });
  }, []);

  const isCollapsed = useCallback(
    (repo: string) => !expandedRepos.has(repo),
    [expandedRepos],
  );

  const reload = useCallback(() => {
    setFetchStatus('loading');
    setReloadNonce((n) => n + 1);
  }, []);

  return {
    repoFullName,
    visibleRepoName: repoFullName?.split('/')[1] ?? repoFullName,
    runs,
    grouped,
    summary,
    status: guest ? 'idle' : fetchStatus,
    error,
    isCollapsed,
    toggleRepo,
    reload,
  };
}
