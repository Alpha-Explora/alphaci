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

/**
 * The Code tab's repository browser: a branch (or one commit, when the Commits
 * tab's "Browse files" opened it), a path in it, and that path's listing.
 */
export function useCodeBrowserViewModel({
  projectId,
  initialCommit,
}: Readonly<{
  projectId: string;
  initialCommit: BrowseCommit | null;
}>): CodeBrowserViewModel {
  const [branches, setBranches] = useState<RepoBranch[]>([]);
  const [canCreateBranch, setCanCreateBranch] = useState(false);
  // The commit being browsed. Its SHA is the first `chosenRef`, so the branch
  // list's default below never replaces it.
  const [commit, setCommit] = useState<BrowseCommit | null>(initialCommit);
  /*
   * TWO refs, deliberately.
   *
   * `chosenRef` is the branch a PERSON picked, and it is the only ref in the
   * fetch effect's dependencies. `resolvedRef` is whatever the server or the
   * branch list settled on, and feeds the picker's display value only.
   *
   * Collapsing them into one piece of state made the effect retrigger itself:
   * it depended on the ref, and its own response set the ref, so every cold
   * open fetched the same listing twice. Separating "what was asked for" from
   * "what came back" is what makes one open cost one request.
   */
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

  // Branches load once. The ref is only DEFAULTED from the response, never
  // forced: once someone picks a branch, a re-render must not yank them back.
  useEffect(() => {
    const lease = branchRequests.begin();
    getProjectBranches(projectId)
      .then((data) => {
        if (!lease.isCurrent()) return;
        setBranches(data.branches);
        setCanCreateBranch(data.canCreateBranch);
        // Display only — this must not move `chosenRef`, or the fetch effect
        // fires a second time for a listing it already has.
        setResolvedRef((current) => current ?? data.defaultBranch);
        // The list is role-filtered and may not contain the default branch
        // (`main`). Only then is a ref asked for explicitly; otherwise the
        // server's own default stands and a cold open stays one request.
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
        // Non-fatal: the file listing below resolves its own ref server-side,
        // so a failed branch list costs the picker, not the tab.
        if (lease.isCurrent()) setBranches([]);
      });
    return lease.cancel;
  }, [projectId, branchRequests]);

  /*
   * The effect only STARTS the request; every setState happens in a promise
   * callback. Resetting loading/error synchronously in an effect body triggers
   * a cascading render (react-hooks/set-state-in-effect), so the spinner is
   * raised by the handlers that cause navigation instead — see openEntry and
   * the branch picker — and `loading` simply starts true for the first render.
   */
  const load = useCallback(() => {
    const lease = listingRequests.begin();
    getProjectFiles(projectId, { path, ref: chosenRef })
      .then((data) => {
        if (!lease.isCurrent()) return;
        setListing(data);
        setError(null);
        // Adopt what the server resolved so the picker stops reading as "no
        // branch". Safe because `resolvedRef` is not a dependency of this
        // effect.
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

  // What last changed this folder (or file) and each entry in it. Asked for
  // only once the listing for the current path is on screen.
  const commits = useFileCommitsViewModel({
    projectId,
    path,
    ref: !loading && !error && listing ? listing.ref : null,
  });

  // Breadcrumb segments, each carrying the path that leads back to it.
  const crumbs = useMemo(() => {
    if (!path) return [];
    const parts = path.split('/').filter(Boolean);
    return parts.map((label, index) => ({
      label,
      path: parts.slice(0, index + 1).join('/'),
    }));
  }, [path]);

  /** Raises the spinner here rather than in the effect — see `load`. */
  function goTo(nextPath: string) {
    setLoading(true);
    setPath(nextPath);
  }

  function openEntry(entry: RepoContentEntry) {
    // Only directories and files are navigable. A symlink or submodule points
    // somewhere this browser cannot follow, so it renders as a dead row rather
    // than a link that would 404.
    if (entry.type === 'dir' || entry.type === 'file') goTo(entry.path);
  }

  /** Opens a branch at its top level: a picked one, or the browsed commit's own. */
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
