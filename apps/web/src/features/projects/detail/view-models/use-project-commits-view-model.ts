'use client';

import { useEffect, useState } from 'react';

import { projectsRepository } from '../../data/projects-repository';
import type { ProjectStatus } from '../../model/projects-types';
import {
  appendCommitsPage,
  branchOptions,
  COMMITS_PAGE_SIZE,
  normalizeCommitsPage,
  type CommitRow,
  type CommitsPage,
} from '../model/commit-list-rules';
import {
  githubReadFailure,
  needsGithubSignIn,
  type GithubReadFailure,
} from '../model/github-read-failure';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface ProjectCommitsViewModel {
  status: ProjectStatus;
  error: string | null;
  signInHref: string | null;
  branch: string | null;
  branchOptions: string[];
  rows: CommitRow[];
  readAt: number;
  hasMore: boolean;
  loadingMore: boolean;
  loadMoreError: string | null;
  selectBranch: (branch: string) => void;
  loadMore: () => Promise<void>;
  retry: () => void;
}

interface LoadedState {
  key: string;
  projectId: string;
  page: CommitsPage;
  readAt: number;
}

interface FailedState {
  key: string;
  failure: GithubReadFailure;
}

const EMPTY_PAGE: CommitsPage = {
  branch: null,
  branches: [],
  items: [],
  next: null,
};

function readFailure(cause: unknown, projectId: string): GithubReadFailure {
  return githubReadFailure(cause, {
    projectId,
    subject: "show this repository's commits",
    notFound:
      'This repository is not available to you, or it no longer exists.',
    fallback: 'Commits could not be read from GitHub.',
  });
}

const LOAD_MORE_ERROR = 'Unable to load older commits. Try again in a moment.';

async function readOlderCommits(
  projectId: string,
  branch: string | null,
  before: string,
): Promise<{ page: CommitsPage; readAt: number }> {
  const response = await projectsRepository.commits(projectId, {
    branch,
    limit: COMMITS_PAGE_SIZE,
    before,
  });
  return { page: normalizeCommitsPage(response), readAt: Date.now() };
}

function queryKey(
  projectId: string,
  branch: string | null,
  attempt: number,
): string {
  return JSON.stringify([projectId, branch, attempt]);
}

function statusFor(
  key: string,
  loaded: LoadedState | null,
  failed: FailedState | null,
): ProjectStatus {
  if (loaded?.key === key) return 'ready';
  if (failed?.key === key) return 'error';
  return 'loading';
}

interface DerivedCommits {
  status: ProjectStatus;
  page: CommitsPage;
  failure: GithubReadFailure | null;
  branch: string | null;
  knownBranches: string[];
  readAt: number;
}

function deriveCommits(input: {
  key: string;
  projectId: string;
  chosenBranch: string | null;
  loaded: LoadedState | null;
  failed: FailedState | null;
}): DerivedCommits {
  const { key, projectId, chosenBranch, loaded, failed } = input;
  const status = statusFor(key, loaded, failed);
  const page = status === 'ready' && loaded ? loaded.page : EMPTY_PAGE;
  const sameProject = loaded !== null && loaded.projectId === projectId;
  return {
    status,
    page,
    failure: status === 'error' && failed ? failed.failure : null,
    branch: page.branch ?? chosenBranch,
    knownBranches: sameProject ? loaded.page.branches : [],
    readAt: loaded ? loaded.readAt : 0,
  };
}

export function useProjectCommitsViewModel(options: {
  projectId: string;
  initialBranch?: string | null;
}): ProjectCommitsViewModel {
  const { projectId } = options;
  const [chosenBranch, setChosenBranch] = useState<string | null>(
    options.initialBranch ?? null,
  );
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<LoadedState | null>(null);
  const [failed, setFailed] = useState<FailedState | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const requests = useLatestRequestSequence();
  const key = queryKey(projectId, chosenBranch, attempt);

  useEffect(() => {
    if (!projectId) return;
    const lease = requests.begin();
    projectsRepository
      .commits(projectId, { branch: chosenBranch, limit: COMMITS_PAGE_SIZE })
      .then((response) => {
        if (!lease.isCurrent()) return;
        setLoaded({
          key,
          projectId,
          page: normalizeCommitsPage(response),
          readAt: Date.now(),
        });
      })
      .catch((cause: unknown) => {
        if (!lease.isCurrent()) return;
        setFailed({ key, failure: readFailure(cause, projectId) });
      });
  }, [projectId, chosenBranch, key, requests]);

  const { status, page, failure, branch, knownBranches, readAt } =
    deriveCommits({
      key,
      projectId,
      chosenBranch,
      loaded,
      failed,
    });

  function selectBranch(next: string) {
    if (!next || next === branch) return;
    setLoadMoreError(null);
    setChosenBranch(next);
  }

  function retry() {
    setLoadMoreError(null);
    setAttempt((value) => value + 1);
  }

  async function loadMore() {
    if (!page.next || loadingMore) return;
    const askedKey = key;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const { page: more, readAt } = await readOlderCommits(
        projectId,
        branch,
        page.next,
      );
      setLoaded((current) =>
        current?.key === askedKey
          ? { ...current, page: appendCommitsPage(current.page, more), readAt }
          : current,
      );
    } catch (cause) {
      setLoadMoreError(
        needsGithubSignIn(cause)
          ? readFailure(cause, projectId).message
          : LOAD_MORE_ERROR,
      );
    } finally {
      setLoadingMore(false);
    }
  }

  return {
    status,
    error: failure ? failure.message : null,
    signInHref: failure ? failure.signInHref : null,
    branch,
    branchOptions: branchOptions(knownBranches, branch),
    rows: page.items,
    readAt,
    hasMore: page.next !== null,
    loadingMore,
    loadMoreError,
    selectBranch,
    loadMore,
    retry,
  };
}
