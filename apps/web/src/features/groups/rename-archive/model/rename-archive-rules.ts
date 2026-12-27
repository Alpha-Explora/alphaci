import { ApiError } from '@/shared/api/request';

export interface RenameArchiveTarget {
  kind: 'project' | 'repository';
  id: string;
  name: string;
  repositories?: number;
}

export type RenameArchiveAction = 'rename' | 'archive' | 'restore';

const REPOSITORY_NAME = /^(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;
const PROJECT_NAME_MAX = 200;

export function nameProblem(
  { kind, name: current }: RenameArchiveTarget,
  value: string,
): string | null {
  const name = value.trim();
  if (!name || name === current) return '';
  if (kind === 'project') return name.length > PROJECT_NAME_MAX ? '' : null;
  return REPOSITORY_NAME.test(name)
    ? null
    : 'Use letters, numbers, dots, dashes and underscores.';
}

const REFUSALS: Record<number, string> = {
  0: 'AlphaCI did not answer. Try again in a moment.',
  401: 'Your session expired. Please sign in again.',
  404: 'It no longer exists. Refresh the page.',
};

export function renameArchiveError(cause: unknown): string {
  if (!(cause instanceof ApiError)) return 'That did not work. Try again.';
  return REFUSALS[cause.status] ?? cause.message;
}

const PAST: Record<RenameArchiveAction, string> = {
  rename: 'Renamed',
  archive: 'Archived',
  restore: 'Restored',
};

export function doneText(
  action: RenameArchiveAction,
  target: RenameArchiveTarget,
  name: string,
): string {
  return action === 'rename'
    ? `${PAST.rename} ${target.name} to ${name}.`
    : `${PAST[action]} ${target.name}.`;
}
