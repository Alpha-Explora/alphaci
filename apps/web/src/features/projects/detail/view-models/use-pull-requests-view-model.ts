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

/**
 * The Pull requests tab's list. Arriving on a pull request, the list starts on
 * All and that row starts expanded: the one behind a commit is usually merged.
 */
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
  // Bumped to re-read the list when the filter did not change, e.g. after
  // opening a pull request while "Open" was already selected.
  const [reloadKey, setReloadKey] = useState(0);
  // The pull request to open expanded when the list next renders: the one
  // just created, so its merge controls are right there, or one the compose
  // screen pointed at because it already exists.
  const [focusNumber, setFocusNumber] = useState<number | null>(
    initialFocusNumber ?? null,
  );
  const [items, setItems] = useState<PullRequestSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requests = useLatestRequestSequence();

  /*
   * No synchronous setState — see the note in pipeline-runs-tab. `loading`
   * starts true for the first paint, and the handlers below raise it
   * themselves. A newer request (another filter) makes this one stale.
   */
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
    // A merge changes the row's state and usually empties it from "Open", so
    // the list is re-read rather than patched in place.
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

/**
 * One pull request row's changed files. They load on expand: a diff for every
 * pull request in the list would be dozens of requests for something nobody
 * has asked to read yet. A focused row starts expanded and loads at once.
 */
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

  // Resolves only; whoever starts a load raises `loading` first.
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

  // `loading` already started true for a focused row, so nothing is set
  // synchronously here.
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
