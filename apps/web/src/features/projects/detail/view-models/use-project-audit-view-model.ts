'use client';

import { useEffect, useRef, useState } from 'react';

import type {
  ProjectAuditPerson,
  ProjectAuditRepository,
} from '@/shared/api/contracts';
import { useLatestRequestSequence } from '@/shared/async/latest-request-sequence';
import { downloadBlob } from '@/shared/browser/download-blob';

import { projectsRepository } from '../../data/projects-repository';
import type { ProjectStatus } from '../../model/projects-types';
import {
  appendAuditPage,
  AUDIT_PAGE_SIZE,
  normalizeAuditPage,
  type AuditGithubSync,
  type AuditPage,
  type AuditRow,
} from '../model/audit-event-rules';
import {
  AUDIT_EXPORT_MAX,
  AUDIT_EXPORT_PAGE,
  auditCsv,
  auditFileName,
} from '../model/audit-export-rules';
import {
  activeAuditFilters,
  auditRequest,
  NO_AUDIT_FILTERS,
  type AuditFilters,
} from '../model/audit-filter-rules';
import { githubReadFailure } from '../model/github-read-failure';
import {
  useLazyProjectQuery,
  type LazyProjectQuery,
} from './use-lazy-project-query';

export interface ProjectAuditViewModel {
  status: ProjectStatus;
  error: string | null;
  recording: boolean;
  rows: AuditRow[];
  people: ProjectAuditPerson[];
  repositories: ProjectAuditRepository[];
  filters: AuditFilters;
  setFilters: (patch: Partial<AuditFilters>) => void;
  narrowed: boolean;
  refreshing: boolean;
  filterError: string | null;
  exporting: boolean;
  exportNote: string | null;
  exportCsv: (projectName: string) => Promise<void>;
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
const FILTER_ERROR =
  'The filtered events could not be loaded. Try again in a moment.';
const SEARCH_DELAY_MS = 300;
const LOAD_MORE_ERROR =
  'Unable to load older audit events. Try again in a moment.';

export const AUDIT_STALE_REFRESH_MS = 5000;
export const AUDIT_STALE_REFRESH_MAX = 2;

async function loadFirstPage(
  projectId: string,
  filters: AuditFilters = NO_AUDIT_FILTERS,
): Promise<AuditState> {
  const response = await projectsRepository.audit(
    projectId,
    auditRequest(filters, AUDIT_PAGE_SIZE),
  );
  return { page: normalizeAuditPage(response), readAt: Date.now() };
}

function loadUnfiltered(projectId: string): Promise<AuditState> {
  return loadFirstPage(projectId);
}

async function loadOlderPage(
  projectId: string,
  filters: AuditFilters,
  before: string,
  limit = AUDIT_PAGE_SIZE,
): Promise<AuditState> {
  const response = await projectsRepository.audit(projectId, {
    ...auditRequest(filters, limit),
    before,
  });
  return { page: normalizeAuditPage(response), readAt: Date.now() };
}

async function loadForExport(
  projectId: string,
  filters: AuditFilters,
): Promise<{
  rows: AuditRow[];
  people: ProjectAuditPerson[];
  more: boolean;
}> {
  const rows: AuditRow[] = [];
  const people: ProjectAuditPerson[] = [];
  let next: string | null = null;
  do {
    const response = await projectsRepository.audit(projectId, {
      ...auditRequest(filters, AUDIT_EXPORT_PAGE),
      ...(next ? { before: next } : {}),
    });
    const page = normalizeAuditPage(response);
    rows.push(...page.items);
    people.push(...page.people);
    next = page.next;
  } while (next && rows.length < AUDIT_EXPORT_MAX);
  return { rows, people, more: next !== null };
}

const EMPTY_PAGE: AuditPage = {
  enabled: true,
  items: [],
  next: null,
  githubSync: null,
  people: [],
  repositories: [],
};

interface StaleRefreshInput {
  projectId: string;
  enabled: boolean;
  stale: boolean;
  readAt: number;
  load: (projectId: string) => Promise<AuditState>;
  olderLoaded: () => boolean;
  replace: (next: AuditState) => void;
}

function useStaleAuditRefresh(input: StaleRefreshInput) {
  const { projectId, enabled, stale, readAt, load, olderLoaded, replace } =
    input;
  const attempts = useRef({ projectId, count: 0 });
  const latest = useRef({ load, olderLoaded, replace });
  useEffect(() => {
    latest.current = { load, olderLoaded, replace };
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
      latest.current
        .load(projectId)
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

function useAuditFilters(
  projectId: string,
  query: LazyProjectQuery<AuditState>,
  onReplaced: () => void,
) {
  const [state, setState] = useState({ projectId, filters: NO_AUDIT_FILTERS });
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requests = useLatestRequestSequence();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), [projectId]);
  const filters =
    state.projectId === projectId ? state.filters : NO_AUDIT_FILTERS;

  async function read(next: AuditFilters) {
    const lease = requests.begin();
    try {
      const page = await loadFirstPage(projectId, next);
      if (!lease.isCurrent()) return;
      query.replace(page);
      onReplaced();
    } catch {
      if (lease.isCurrent()) setError(FILTER_ERROR);
    } finally {
      if (lease.isCurrent()) setRefreshing(false);
    }
  }

  function setFilters(patch: Partial<AuditFilters>) {
    const next = { ...filters, ...patch };
    setState({ projectId, filters: next });
    setRefreshing(true);
    setError(null);
    requests.invalidate();
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => void read(next),
      patch.search === undefined || patch.category !== undefined
        ? 0
        : SEARCH_DELAY_MS,
    );
  }

  return { filters, setFilters, refreshing, error };
}

function useAuditExport(projectId: string, filters: AuditFilters) {
  const [exporting, setExporting] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  async function exportCsv(projectName: string) {
    if (exporting) return;
    setExporting(true);
    setNote(null);
    try {
      const { rows, people, more } = await loadForExport(projectId, filters);
      downloadBlob(
        auditFileName(projectName, new Date()),
        new Blob([auditCsv(rows, people)], { type: 'text/csv;charset=utf-8' }),
      );
      if (more)
        setNote(
          `The file has the newest ${String(rows.length)} events. Narrow the filters to export older ones.`,
        );
    } catch {
      setNote('The export could not be made. Try again in a moment.');
    } finally {
      setExporting(false);
    }
  }
  return { exporting, exportNote: note, exportCsv };
}

export function useProjectAuditViewModel(options: {
  projectId: string;
  enabled: boolean;
}): ProjectAuditViewModel {
  const { projectId, enabled } = options;
  const query = useLazyProjectQuery<AuditState>({
    projectId,
    enabled,
    load: loadUnfiltered,
    errorMessage: LOAD_ERROR,
  });
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<SyncFailure | null>(null);
  const olderLoaded = useRef(false);
  const olderPages = useLatestRequestSequence();
  const page = query.data?.page ?? EMPTY_PAGE;
  const readAt = query.data?.readAt ?? 0;
  const { next } = page;
  const { filters, setFilters, refreshing, error } = useAuditFilters(
    projectId,
    query,
    () => {
      olderLoaded.current = false;
      setLoadMoreError(null);
    },
  );
  const exports = useAuditExport(projectId, filters);
  useStaleAuditRefresh({
    projectId,
    enabled,
    stale: page.githubSync?.status === 'stale',
    readAt,
    load: (id) => loadFirstPage(id, filters),
    olderLoaded: () => olderLoaded.current,
    replace: query.replace,
  });

  async function loadMore() {
    if (!next || loadingMore) return;
    const lease = olderPages.begin();
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const older = await loadOlderPage(projectId, filters, next);
      if (!lease.isCurrent()) return;
      olderLoaded.current = true;
      query.setData((current) =>
        current
          ? {
              page: appendAuditPage(current.page, older.page),
              readAt: older.readAt,
            }
          : current,
      );
    } catch {
      if (lease.isCurrent()) setLoadMoreError(LOAD_MORE_ERROR);
    } finally {
      setLoadingMore(false);
    }
  }

  async function syncNow() {
    if (syncing) return;
    setSyncing(true);
    setSyncError(null);
    const ids = page.repositories.map(({ id }) => id);
    try {
      await Promise.all(
        (ids.length > 0 ? ids : [projectId]).map((id) =>
          projectsRepository.syncAudit(id),
        ),
      );
      olderPages.invalidate();
      query.replace(await loadFirstPage(projectId, filters));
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
    recording: page.enabled,
    rows: page.items,
    people: page.people,
    repositories: page.repositories,
    filters,
    setFilters: (patch) => {
      olderPages.invalidate();
      setFilters(patch);
    },
    narrowed: activeAuditFilters(filters) > 0 || filters.search.trim() !== '',
    refreshing,
    filterError: error,
    ...exports,
    githubSync: page.githubSync,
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
