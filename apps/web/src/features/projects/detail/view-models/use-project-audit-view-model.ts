'use client';

import { useEffect, useRef, useState } from 'react';

import { projectsRepository } from '../../data/projects-repository';
import type { ProjectStatus } from '../../model/projects-types';
import {
  appendAuditPage,
  AUDIT_PAGE_SIZE,
  filterAuditRows,
  normalizeAuditPage,
  showAuditFilters,
  type AuditFilter,
  type AuditGithubSync,
  type AuditPage,
  type AuditRow,
} from '../model/audit-event-rules';
import { githubReadFailure } from '../model/github-read-failure';
import { useLazyProjectQuery } from './use-lazy-project-query';

export interface ProjectAuditViewModel {
  status: ProjectStatus;
  error: string | null;
  recording: boolean;
  rows: AuditRow[];
  filteredRows: AuditRow[];
  filter: AuditFilter;
  setFilter: (filter: AuditFilter) => void;
  showFilters: boolean;
  githubSync: AuditGithubSync | null;
  syncing: boolean;
  syncError: string | null;
  syncSignInHref: string | null;
  syncNow: () => Promise<void>;
  readAt: number;
  hasMore: boolean;
  loadingMore: boolean;
  loadMoreError: string | null;
  loadMore: () => Promise<void>;
}

interface AuditState {
  page: AuditPage;
  readAt: number;
}

interface SyncFailure {
  message: string;
  signInHref: string | null;
}

const LOAD_ERROR = 'Unable to load audit events.';
const LOAD_MORE_ERROR =
  'Unable to load older audit events. Try again in a moment.';

export const AUDIT_STALE_REFRESH_MS = 5000;
export const AUDIT_STALE_REFRESH_MAX = 2;

async function loadFirstPage(projectId: string): Promise<AuditState> {
  const response = await projectsRepository.audit(projectId, {
    limit: AUDIT_PAGE_SIZE,
  });
  return { page: normalizeAuditPage(response), readAt: Date.now() };
}

async function loadOlderPage(
  projectId: string,
  before: string,
): Promise<AuditState> {
  const response = await projectsRepository.audit(projectId, {
    limit: AUDIT_PAGE_SIZE,
    before,
  });
  return { page: normalizeAuditPage(response), readAt: Date.now() };
}

function pageParts(state: AuditState | null): {
  next: string | null;
  rows: AuditRow[];
  githubSync: AuditGithubSync | null;
  recording: boolean;
  readAt: number;
} {
  if (!state)
    return {
      next: null,
      rows: [],
      githubSync: null,
      recording: true,
      readAt: 0,
    };
  const { page, readAt } = state;
  return {
    next: page.next,
    rows: page.items,
    githubSync: page.githubSync,
    recording: page.enabled,
    readAt,
  };
}

interface StaleRefreshInput {
  projectId: string;
  enabled: boolean;
  stale: boolean;
  readAt: number;
  olderLoaded: () => boolean;
  replace: (next: AuditState) => void;
}

function useStaleAuditRefresh(input: StaleRefreshInput) {
  const { projectId, enabled, stale, readAt, olderLoaded, replace } = input;
  const attempts = useRef({ projectId, count: 0 });
  const latest = useRef({ olderLoaded, replace });
  useEffect(() => {
    latest.current = { olderLoaded, replace };
  });

  useEffect(() => {
    if (attempts.current.projectId !== projectId)
      attempts.current = { projectId, count: 0 };
    if (!enabled || !stale || attempts.current.count >= AUDIT_STALE_REFRESH_MAX)
      return;
    let active = true;
    const timer = setTimeout(() => {
      if (latest.current.olderLoaded()) return;
      attempts.current.count += 1;
      loadFirstPage(projectId)
        .then((state) => {
          if (active) latest.current.replace(state);
        })
        .catch(() => undefined);
    }, AUDIT_STALE_REFRESH_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [projectId, enabled, stale, readAt]);
}

function syncFailure(cause: unknown, projectId: string): SyncFailure {
  const failure = githubReadFailure(cause, {
    projectId,
    subject: "sync this repository's GitHub activity",
    notFound:
      'This repository is not available to you, or it no longer exists.',
    fallback: "Couldn't sync with GitHub. Try again in a moment.",
  });
  return { message: failure.message, signInHref: failure.signInHref };
}

export function useProjectAuditViewModel(options: {
  projectId: string;
  enabled: boolean;
}): ProjectAuditViewModel {
  const { projectId, enabled } = options;
  const query = useLazyProjectQuery<AuditState>({
    projectId,
    enabled,
    load: loadFirstPage,
    errorMessage: LOAD_ERROR,
  });
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [filter, setFilter] = useState<AuditFilter>('all');
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<SyncFailure | null>(null);
  const { next, rows, githubSync, recording, readAt } = pageParts(query.data);
  const olderLoaded = useRef(false);
  useStaleAuditRefresh({
    projectId,
    enabled,
    stale: githubSync?.status === 'stale',
    readAt,
    olderLoaded: () => olderLoaded.current,
    replace: query.replace,
  });

  async function loadMore() {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const { page, readAt } = await loadOlderPage(projectId, next);
      olderLoaded.current = true;
      query.setData((current) =>
        current
          ? { page: appendAuditPage(current.page, page), readAt }
          : current,
      );
    } catch {
      setLoadMoreError(LOAD_MORE_ERROR);
    } finally {
      setLoadingMore(false);
    }
  }

  async function syncNow() {
    if (syncing) return;
    setSyncing(true);
    setSyncError(null);
    try {
      await projectsRepository.syncAudit(projectId);
      query.replace(await loadFirstPage(projectId));
      olderLoaded.current = false;
      setLoadMoreError(null);
    } catch (cause) {
      setSyncError(syncFailure(cause, projectId));
    } finally {
      setSyncing(false);
    }
  }

  return {
    status: query.status,
    error: query.error,
    recording,
    rows,
    filteredRows: filterAuditRows(rows, filter),
    filter,
    setFilter,
    showFilters: showAuditFilters(rows, githubSync),
    githubSync,
    syncing,
    syncError: syncError ? syncError.message : null,
    syncSignInHref: syncError ? syncError.signInHref : null,
    syncNow,
    readAt,
    hasMore: next !== null,
    loadingMore,
    loadMoreError,
    loadMore,
  };
}
