import type {
  ProjectAuditEvent,
  ProjectAuditEventsResponse,
  ProjectAuditGithubSync,
  ProjectAuditPerson,
  ProjectAuditRepository,
} from '@/shared/api/contracts';

import {
  auditAction,
  auditReference,
  type AuditAction,
} from './audit-action-rules';
import { metaNumber, metaText, type AuditMetadata } from './audit-label-rules';
import { commitTitle } from './commit-list-rules';

export const AUDIT_PAGE_SIZE = 50;

export type AuditScope = 'repository' | 'project' | 'github';

export interface AuditPushCommit {
  sha: string;
  shortSha: string;
  title: string;
}

export interface AuditRow extends AuditAction {
  id: string;
  eventCode: string;
  reference: string | null;
  actorId: string | null;
  actorLogin: string | null;
  actorRole: string | null;
  createdAt: string;
  scope: AuditScope;
  restored: boolean;
  commits: AuditPushCommit[];
  moreCommits: number;
}

export type AuditGithubSync = ProjectAuditGithubSync;

export interface AuditPage {
  enabled: boolean;
  items: AuditRow[];
  next: string | null;
  githubSync: AuditGithubSync | null;
  people: ProjectAuditPerson[];
  repositories: ProjectAuditRepository[];
}

export function auditPushCommits(meta: AuditMetadata): AuditPushCommit[] {
  const listed = Array.isArray(meta.commits) ? meta.commits : [];
  return listed.flatMap((value): AuditPushCommit[] => {
    const raw =
      typeof value === 'object' && value !== null
        ? (value as AuditMetadata)
        : {};
    const sha = metaText(raw.sha);
    if (!sha) return [];
    return [
      {
        sha,
        shortSha: sha.slice(0, 7),
        title: commitTitle(metaText(raw.message)),
      },
    ];
  });
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function auditRelativeTime(iso: string, now: number): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return '';
  const elapsed = Math.max(0, now - at);
  if (elapsed < MINUTE) return 'just now';
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)}m ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)}h ago`;
  return `${Math.floor(elapsed / DAY)}d ago`;
}

export function auditAbsoluteTime(iso: string): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(at);
}

function pushCommitsOf(
  eventCode: string,
  metadata: AuditMetadata,
): Pick<AuditRow, 'commits' | 'moreCommits'> {
  if (eventCode !== 'github.push') return { commits: [], moreCommits: 0 };
  const commits = auditPushCommits(metadata);
  const size = metaNumber(metadata.size) ?? commits.length;
  return { commits, moreCommits: Math.max(0, size - commits.length) };
}

function rowFrom(event: ProjectAuditEvent): AuditRow {
  const { eventCode, metadata } = event;
  return {
    id: event.id,
    eventCode,
    ...auditAction(event),
    reference: auditReference(event),
    actorId: event.actorUserId,
    actorLogin: event.actorLogin ?? metaText(metadata.githubLogin),
    actorRole: metaText(metadata.actorRole),
    createdAt: event.createdAt,
    scope: event.scope,
    restored: metadata.backfilledFromOutbox === true,
    ...pushCommitsOf(eventCode, metadata),
  };
}

export function normalizeAuditPage(
  response: ProjectAuditEventsResponse,
): AuditPage {
  return {
    enabled: response.enabled,
    items: response.items.map(rowFrom),
    next: response.next,
    githubSync: response.githubSync ?? null,
    people: response.people ?? [],
    repositories: response.repositories ?? [],
  };
}

export function appendAuditPage(
  current: AuditPage,
  page: AuditPage,
): AuditPage {
  const seen = new Set(current.items.map((row) => row.id));
  return {
    enabled: current.enabled && page.enabled,
    items: [...current.items, ...page.items.filter((row) => !seen.has(row.id))],
    next: page.next,
    githubSync: page.githubSync ?? current.githubSync,
    people: current.people,
    repositories: current.repositories,
  };
}

export function auditEmptyMessage(enabled: boolean, narrowed = false): string {
  if (enabled && narrowed) return 'Nothing matches these filters.';
  return enabled
    ? 'No activity recorded yet.'
    : 'Audit recording is turned off for this deployment.';
}

export function auditLoadMoreLabel(loading: boolean): string {
  return loading ? 'Loading...' : 'Load more';
}

export interface AuditSyncLine {
  tone: 'ok' | 'pending' | 'warning';
  text: string;
}

export function auditSyncLine(
  sync: AuditGithubSync | null,
  now: number,
): AuditSyncLine | null {
  if (!sync) return null;
  const ago = sync.syncedAt ? auditRelativeTime(sync.syncedAt, now) : '';
  if (sync.status === 'ok') {
    return {
      tone: 'ok',
      text: ago ? `GitHub activity synced ${ago}` : 'GitHub activity synced',
    };
  }
  const last = ago ? ` (last synced ${ago})` : '';
  if (sync.status === 'stale') {
    return {
      tone: 'pending',
      text: `Reading GitHub activity… showing what was saved for now${last}`,
    };
  }
  return {
    tone: 'warning',
    text: `Couldn't reach GitHub just now — showing what was saved${last}`,
  };
}

export function auditSyncButtonLabel(syncing: boolean): string {
  return syncing ? 'Syncing...' : 'Sync now';
}

export function pushCommitsToggleLabel(open: boolean): string {
  return open ? 'Hide commits' : 'Show commits';
}
