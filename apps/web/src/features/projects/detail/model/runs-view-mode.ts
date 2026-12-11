import type { AppRole } from '@/shared/api/contracts';

export type RunsViewMode = 'deep' | 'summary';

const DEEP_DEBUG_ROLES: ReadonlySet<AppRole> = new Set(['member']);

export function runsViewModeFor(
  role: AppRole | null | undefined,
): RunsViewMode {
  return role != null && DEEP_DEBUG_ROLES.has(role) ? 'deep' : 'summary';
}
