import {
  canCreateProjectFolder,
  canCreateRepository,
  canImportRepository,
  canManageEnvVars,
  canManageHosting,
  canManageProjectLifecycle,
  canManageRequirements,
  isAllowedPullRequestRoute,
  repositoryCreateRequiresProject,
  repositoryImportRequiresProject,
} from '@alphaci/persona-rules';
import {
  PIPELINE_BRANCHES,
  QA_BRANCH,
  WORKING_BRANCH,
} from '#kernel/config/pipeline-branches';
import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';

export {
  canCreateProjectFolder,
  canCreateRepository,
  canImportRepository,
  canManageEnvVars,
  canManageHosting,
  canManageProjectLifecycle,
  canManageRequirements,
  isAllowedPullRequestRoute,
  repositoryCreateRequiresProject,
  repositoryImportRequiresProject,
};

export function canMergeViaWorkspace(
  role: PlatformAppRole,
  base: string,
  head: string,
): boolean {
  return isAllowedPullRequestRoute(role, head, base);
}

export function canCreatePullRequest(
  role: PlatformAppRole,
  base: string,
  head: string,
): boolean {
  return isAllowedPullRequestRoute(role, head, base);
}

const BROWSER_TEST_ROLES: readonly PlatformAppRole[] = [
  'admin',
  'lead',
  'member',
];

export function canAddBrowserTests(
  role: PlatformAppRole | null | undefined,
): boolean {
  return role != null && BROWSER_TEST_ROLES.includes(role);
}

export function canCreateWorkspaceBranch(
  role: PlatformAppRole | null | undefined,
): boolean {
  return role != null && BROWSER_TEST_ROLES.includes(role);
}

const REPOSITORY_FEATURE_GATED_ROLES: readonly PlatformAppRole[] = ['member'];

export function repositoryCreateRequiresFeature(
  role: PlatformAppRole,
): boolean {
  return REPOSITORY_FEATURE_GATED_ROLES.includes(role);
}

const REPOSITORY_ASSIGNEE_ROLES: readonly PlatformAppRole[] = ['member'];

export function canBeAssignedRepository(role: PlatformAppRole): boolean {
  return REPOSITORY_ASSIGNEE_ROLES.includes(role);
}

export function selfServicePullRequestBase(
  existingBranches: Iterable<string>,
): string | null {
  const existing = new Set(existingBranches);
  for (const candidate of [WORKING_BRANCH, QA_BRANCH]) {
    if (existing.has(candidate)) return candidate;
  }
  return null;
}

export function visibleBranchesFor<T extends { name: string }>(
  role: string,
  branches: readonly T[],
): T[] {
  switch (role) {
    case 'admin':
    case 'lead':
      return [...branches];
    case 'qa':
      return branches.filter((b) =>
        (PIPELINE_BRANCHES as readonly string[]).includes(b.name),
      );
    case 'member':
      return [...branches];
    default:
      return branches.filter((b) => b.name === WORKING_BRANCH);
  }
}
