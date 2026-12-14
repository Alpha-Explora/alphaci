import type { WorkspaceRole } from '@alphaci/api-contracts';

import type { AccessScope } from './access-directory.port';

export interface ProjectOwnership {
  readonly projectId: string;
  readonly ownerId: string;
  readonly workspaceId: string | null;
  readonly repoFullName: string | null;
  readonly status: string;
}

export interface ProjectOwnershipLookup {
  findOwnership(projectId: string): Promise<ProjectOwnership | null>;
}

export const PROJECT_OWNERSHIP = Symbol('ProjectOwnership');

export interface ProjectEnvironmentLookup {
  findProjectsWithEnvironments(
    projectIds: readonly string[],
  ): Promise<Set<string>>;
}

export const PROJECT_ENVIRONMENT_LOOKUP = Symbol('ProjectEnvironmentLookup');

export const PROJECT_MANAGING_ROLES: readonly WorkspaceRole[] = [
  'admin',
  'delegated_lead',
  'member',
];

export const PROJECT_READING_ROLES: readonly WorkspaceRole[] = [
  ...PROJECT_MANAGING_ROLES,
  'viewer',
];

export function canManageProject(
  ownership: ProjectOwnership | null,
  scope: AccessScope,
  roles: readonly WorkspaceRole[] = PROJECT_MANAGING_ROLES,
): boolean {
  if (!ownership) return false;
  if (ownership.ownerId === scope.userId) return true;
  return scope.memberships.some(
    (grant) =>
      grant.workspaceId === ownership.workspaceId && roles.includes(grant.role),
  );
}
