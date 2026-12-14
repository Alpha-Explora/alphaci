'use client';

import { useCallback, useEffect, useState } from 'react';

import { useLatestRequestSequence } from '@/shared/async/latest-request-sequence';

import {
  getProjectPullRequestFiles,
  getProjectPullRequests,
  type PullRequestFile,
  type PullRequestSummary,
} from '../data/project-workspace-api';

export type PullRequestStateFilter = 'open' | 'closed' | 'all';

export type PullRequestsStatus = 'loading' | 'error' | 'ready';

export interface PullRequestsViewModel {
  status: PullRequestsStatus;
  filter: PullRequestStateFilter;
  composing: boolean;
  notice: string | null;
  focusNumber: number | null;
  items: PullRequestSummary[];
  error: string | null;
  changeFilter: (filter: PullRequestStateFilter) => void;
  startComposing: () => void;
  cancelComposing: () => void;
  retry: () => void;
  handleCreated: (pr: PullRequestSummary) => void;
  handleMerged: (pullNumber: number) => void;
  handleViewExisting: (pullNumber: number) => void;
}

export function usePullRequestsViewModel({
  projectId,
  initialFocusNumber,
}: Readonly<{
  projectId: string;
  initialFocusNumber?: number | null;
}>): PullRequestsViewModel {
  const [filter, setFilter] = useState<PullRequestStateFilter>(() =>
    initialFocusNumber == null ? 'open' : 'all',
  );
  const [composing, setComposing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [focusNumber, setFocusNumber] = useState<number | null>(
    initialFocusNumber ?? null,
  );
  const [items, setItems] = useState<PullRequestSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requests = useLatestRequestSequence();

  const load = useCallback(() => {
    const lease = requests.begin();
    getProjectPullRequests(projectId, filter)
      .then((data) => {
        if (!lease.isCurrent()) return;
        setItems(data.pullRequests);
        setError(null);
      })
      .catch(() => {
        if (lease.isCurrent())
          setError('Pull requests could not be read from GitHub.');
      })
      .finally(() => {
        if (lease.isCurrent()) setLoading(false);
      });
    return lease.cancel;
  }, [projectId, filter, requests]);

  useEffect(() => load(), [load, reloadKey]);

  function reloadAt(nextFilter: PullRequestStateFilter | null) {
    setLoading(true);
    if (nextFilter) setFilter(nextFilter);
    setReloadKey((key) => key + 1);
  }

  return {
    filter,
    composing,
    notice,
    focusNumber,
    items,
    status: loading ? 'loading' : error ? 'error' : 'ready',
    error,
    changeFilter: (next) => {
      setLoading(true);
      setFocusNumber(null);
      setFilter(next);
    },
    startComposing: () => {
      setNotice(null);
      setFocusNumber(null);
      setComposing(true);
    },
    cancelComposing: () => setComposing(false),
    retry: () => {
      setLoading(true);
      load();
    },
    handleCreated: (pr) => {
      setComposing(false);
      setNotice(
        `Pull request #${String(pr.number)} opened: ${pr.headRef} → ${pr.baseRef}.`,
      );
      setFocusNumber(pr.number);
      reloadAt('open');
    },
    handleMerged: (pullNumber) => {
      setNotice(`Pull request #${String(pullNumber)} merged.`);
      setFocusNumber(null);
      reloadAt(null);
    },
    handleViewExisting: (pullNumber) => {
      setComposing(false);
      setNotice(null);
      setFocusNumber(pullNumber);
      reloadAt('open');
    },
  };
}

export interface PullRequestFilesViewModel {
  open: boolean;
  files: PullRequestFile[] | null;
  loading: boolean;
  error: string | null;
  toggle: () => void;
  retry: () => void;
}

export function usePullRequestFilesViewModel({
  projectId,
  pullNumber,
  focused,
}: Readonly<{
  projectId: string;
  pullNumber: number;
  focused: boolean;
}>): PullRequestFilesViewModel {
  const [open, setOpen] = useState(focused);
  const [files, setFiles] = useState<PullRequestFile[] | null>(null);
  const [loading, setLoading] = useState(focused);
  const [error, setError] = useState<string | null>(null);
  const requests = useLatestRequestSequence();

  const fetchFiles = useCallback(() => {
    const lease = requests.begin();
    getProjectPullRequestFiles(projectId, pullNumber)
      .then((next) => {
        if (lease.isCurrent()) setFiles(next);
      })
      .catch(() => {
        if (lease.isCurrent()) setError('The changed files could not be read.');
      })
      .finally(() => {
        if (lease.isCurrent()) setLoading(false);
      });
  }, [projectId, pullNumber, requests]);

  const loadFiles = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchFiles();
  }, [fetchFiles]);

  useEffect(() => {
    if (focused) fetchFiles();
  }, [focused, fetchFiles]);

  return {
    open,
    files,
    loading,
    error,
    toggle: () => {
      const next = !open;
      setOpen(next);
      if (next && files === null && !loading) loadFiles();
    },
    retry: loadFiles,
  };
}
