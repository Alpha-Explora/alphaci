import type {
  ProjectAuditCategory,
  ProjectAuditPageRequest,
} from '@/shared/api/contracts';

export type AuditWhen = 'any' | 'today' | 'week' | 'month';

export interface AuditFilters {
  search: string;
  category: ProjectAuditCategory | '';
  actorId: string;
  repositoryId: string;
  when: AuditWhen;
}

export const NO_AUDIT_FILTERS: AuditFilters = {
  search: '',
  category: '',
  actorId: '',
  repositoryId: '',
  when: 'any',
};

export const AUDIT_TYPES: ReadonlyArray<{
  id: AuditFilters['category'];
  label: string;
}> = [
  { id: '', label: 'Everything' },
  { id: 'stories', label: 'Stories' },
  { id: 'qa', label: 'QA' },
  { id: 'release', label: 'Releases' },
  { id: 'code', label: 'Code' },
  { id: 'settings', label: 'Settings and access' },
];

export const AUDIT_TIMES: ReadonlyArray<{ id: AuditWhen; label: string }> = [
  { id: 'any', label: 'Any time' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Last 7 days' },
  { id: 'month', label: 'Last 30 days' },
];

export function choiceFrom<T extends string>(
  choices: ReadonlyArray<{ id: T }>,
  value: string,
  fallback: T,
): T {
  return choices.find(({ id }) => id === value)?.id ?? fallback;
}

export function activeAuditFilters(filters: AuditFilters): number {
  return [
    filters.category,
    filters.actorId,
    filters.repositoryId,
    filters.when === 'any' ? '' : filters.when,
  ].filter(Boolean).length;
}

const DAYS_BACK = { today: 0, week: 6, month: 29 } as const;

function sinceOf(when: AuditWhen, now: Date): string | null {
  if (when === 'any') return null;
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - DAYS_BACK[when],
  ).toISOString();
}

export function auditRequest(
  filters: AuditFilters,
  limit: number,
  now: Date = new Date(),
): ProjectAuditPageRequest {
  const since = sinceOf(filters.when, now);
  const search = filters.search.trim();
  return {
    limit,
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.actorId ? { actorId: filters.actorId } : {}),
    ...(filters.repositoryId ? { repositoryId: filters.repositoryId } : {}),
    ...(since ? { since } : {}),
    ...(search ? { search } : {}),
  };
}
