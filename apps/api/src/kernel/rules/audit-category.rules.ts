import type { ProjectAuditCategory } from '@alphaci/api-contracts';

export const AUDIT_CATEGORIES = [
  'stories',
  'qa',
  'release',
  'code',
  'settings',
] as const satisfies readonly ProjectAuditCategory[];

const CODES: Readonly<
  Record<Exclude<ProjectAuditCategory, 'settings'>, readonly string[]>
> = {
  stories: [
    'qa.requirement.%',
    'qa.checklist.%',
    'project.story.%',
    'project.board.%',
    'project.todo.%',
  ],
  qa: [
    'qa.run.%',
    'qa.item.%',
    'qa.automation.%',
    'visual_%',
    'browser_tests_%',
  ],
  release: [
    'qa.promotion.%',
    'qa.iteration.%',
    'deployment_release_%',
    'deployment_target_roll%',
  ],
  code: ['github.%', 'pull_request_%', 'workflow_pr_%', 'repository_branch_%'],
};

export interface AuditCodeFilter {
  like: string[] | null;
  notLike: string[] | null;
}

export function auditCodeFilter(
  category: ProjectAuditCategory | null | undefined,
): AuditCodeFilter {
  if (!category) return { like: null, notLike: null };
  if (category === 'settings')
    return { like: null, notLike: Object.values(CODES).flat() };
  return { like: [...CODES[category]], notLike: null };
}
