import type { ProjectAuditEventItem } from '#kernel/ports/audit.port';
import type { ProjectGithubSyncStatus } from '../lifecycle/projects.service.types';

type Described = Pick<ProjectAuditEventItem, 'metadata'>;

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function itemIdOf({ metadata }: Described): string | null {
  return text(metadata['itemTitle']) ? null : text(metadata['itemId']);
}

export function subjectOf(
  event: Described,
  titles: ReadonlyMap<string, string>,
): string | null {
  const itemId = itemIdOf(event);
  return (
    text(event.metadata['itemTitle']) ??
    (itemId ? (titles.get(itemId) ?? null) : null)
  );
}

const PROJECT_WIDE_CODE = /^qa\.(?:run|item|iteration|automation)\./;

export function repositoryOf(
  event: Pick<ProjectAuditEventItem, 'eventCode' | 'projectId'>,
  names: ReadonlyMap<string, string>,
): string | null {
  if (!event.projectId || PROJECT_WIDE_CODE.test(event.eventCode)) return null;
  return names.get(event.projectId) ?? null;
}

export function repositoryLabel(repoFullName: string): string {
  return repoFullName.split('/').at(-1) ?? repoFullName;
}

const SEVERITY = { ok: 0, stale: 1, failed: 2 } as const;

function oldest(times: ReadonlyArray<string | null>): string | null {
  const known = times.filter((time) => time !== null);
  return known.length === times.length ? (known.sort()[0] ?? null) : null;
}

export function combineSyncStatus(
  results: readonly ProjectGithubSyncStatus[],
): ProjectGithubSyncStatus | null {
  if (results.length === 0) return null;
  const worst = [...results].sort(
    (left, right) => SEVERITY[right.status] - SEVERITY[left.status],
  )[0];
  return {
    status: worst?.status ?? 'ok',
    syncedAt: oldest(results.map(({ syncedAt }) => syncedAt)),
  };
}
