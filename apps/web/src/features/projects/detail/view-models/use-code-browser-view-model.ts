'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { useLatestRequestSequence } from '@/shared/async/latest-request-sequence';

import { browseRefFor } from '../model/browse-ref';
import {
  browseCommitBranch,
  browseCommitRef,
  type BrowseCommit,
} from '../model/code-commit-rules';
import {
  createProjectBranch,
  getProjectBranches,
  getProjectFiles,
  type RepoBranch,
  type RepoContentEntry,
  type RepoContentListing,
} from '../data/project-workspace-api';
import {
  useFileCommitsViewModel,
  type FileCommitsViewModel,
} from './use-file-commits-view-model';

export type CodeBrowserStatus = 'loading' | 'error' | 'ready';

export interface CodeBrowserViewModel {
  status: CodeBrowserStatus;
  branches: RepoBranch[];
  canCreateBranch: boolean;
  commit: BrowseCommit | null;
  chosenRef: string | null;
  resolvedRef: string | null;
  path: string;
  crumbs: Array<{ label: string; path: string }>;
  listing: RepoContentListing | null;
  file: RepoContentListing['file'] | null;
  error: string | null;
  commits: FileCommitsViewModel;
  retry: () => void;
  goTo: (nextPath: string) => void;
  openEntry: (entry: RepoContentEntry) => void;
  showBranch: (nextRef: string | null) => void;
  leaveCommit: () => void;
  createBranch: (branchName: string) => Promise<void>;
}

export function useCodeBrowserViewModel({
  projectId,
  initialCommit,
}: Readonly<{
  projectId: string;
  initialCommit: BrowseCommit | null;
}>): CodeBrowserViewModel {
  const [branches, setBranches] = useState<RepoBranch[]>([]);
  const [canCreateBranch, setCanCreateBranch] = useState(false);
  const [commit, setCommit] = useState<BrowseCommit | null>(initialCommit);
  const [chosenRef, setChosenRef] = useState<string | null>(() =>
    browseCommitRef(initialCommit),
  );
  const [resolvedRef, setResolvedRef] = useState<string | null>(() =>
    browseCommitRef(initialCommit),
  );
  const [path, setPath] = useState('');
  const [listing, setListing] = useState<RepoContentListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const branchRequests = useLatestRequestSequence();
  const listingRequests = useLatestRequestSequence();

  useEffect(() => {
    const lease = branchRequests.begin();
    getProjectBranches(projectId)
      .then((data) => {
        if (!lease.isCurrent()) return;
        setBranches(data.branches);
        setCanCreateBranch(data.canCreateBranch);
        setResolvedRef((current) => current ?? data.defaultBranch);
        const fallback = browseRefFor(
          data.branches.map((branch) => branch.name),
          data.defaultBranch,
        );
        if (fallback !== data.defaultBranch) {
          setResolvedRef(fallback);
          setChosenRef((current) => current ?? fallback);
        }
      })
      .catch(() => {
        if (lease.isCurrent()) setBranches([]);
      });
    return lease.cancel;
  }, [projectId, branchRequests]);

  const load = useCallback(() => {
    const lease = listingRequests.begin();
    getProjectFiles(projectId, { path, ref: chosenRef })
      .then((data) => {
        if (!lease.isCurrent()) return;
        setListing(data);
        setError(null);
        setResolvedRef(data.ref);
      })
      .catch(() => {
        if (lease.isCurrent())
          setError('This path could not be read from GitHub.');
      })
      .finally(() => {
        if (lease.isCurrent()) setLoading(false);
      });
    return lease.cancel;
  }, [projectId, path, chosenRef, listingRequests]);

  useEffect(load, [load]);

  const commits = useFileCommitsViewModel({
    projectId,
    path,
    ref: !loading && !error && listing ? listing.ref : null,
  });

  const crumbs = useMemo(() => {
    if (!path) return [];
    const parts = path.split('/').filter(Boolean);
    return parts.map((label, index) => ({
      label,
      path: parts.slice(0, index + 1).join('/'),
    }));
  }, [path]);

  function goTo(nextPath: string) {
    setLoading(true);
    setPath(nextPath);
  }

  function openEntry(entry: RepoContentEntry) {
    if (entry.type === 'dir' || entry.type === 'file') goTo(entry.path);
  }

  function showBranch(nextRef: string | null) {
    setLoading(true);
    setCommit(null);
    setChosenRef(nextRef);
    setResolvedRef(nextRef);
    setPath('');
  }

  async function createBranch(branchName: string) {
    await createProjectBranch(projectId, branchName);
    const updated = await getProjectBranches(projectId);
    setBranches(updated.branches);
    showBranch(branchName);
  }

  return {
    branches,
    canCreateBranch,
    commit,
    chosenRef,
    resolvedRef,
    path,
    crumbs,
    listing,
    file: listing?.file ?? null,
    status: loading ? 'loading' : error ? 'error' : 'ready',
    error,
    commits,
    retry: () => {
      load();
    },
    goTo,
    openEntry,
    showBranch,
    leaveCommit: () => showBranch(browseCommitBranch(commit)),
    createBranch,
  };
}
