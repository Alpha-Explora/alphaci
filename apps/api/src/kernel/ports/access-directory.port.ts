import type { WorkspaceRole } from '@alphaci/api-contracts';

import type { SpecialAccess } from '#kernel/rules/special-access.rules';
import type { PlatformAppRole } from './platform-admin.port';

export interface WorkspaceMembershipGrant {
  readonly workspaceId: string;
  readonly role: WorkspaceRole;
}

export interface AccessScope {
  readonly userId: string;
  readonly platformAdmin: boolean;
  readonly memberships: readonly WorkspaceMembershipGrant[];
  readonly assignedProjectIds: readonly string[];
}

export interface DirectoryUser {
  readonly id: string;
  readonly login: string | null;
  readonly name: string | null;
  readonly avatarUrl: string | null;
  readonly appRole: PlatformAppRole;
  readonly effectiveRole: PlatformAppRole;
  readonly archived: boolean;
  readonly internal: boolean;
}

export interface ProjectPlacement {
  readonly deliveryProjectId: string | null;
  readonly groupId: string | null;
}

export interface AccessDirectoryPort {
  resolveAccessScope(userId: string): Promise<AccessScope>;
  findEffectiveAppRole(userId: string): Promise<PlatformAppRole>;
  findSpecialAccess(userId: string): Promise<SpecialAccess[]>;
  findUsers(userIds: readonly string[]): Promise<DirectoryUser[]>;
  findUserIdsByLogin(logins: readonly string[]): Promise<Map<string, string>>;
  listActiveWorkspaceMembers(workspaceId: string): Promise<DirectoryUser[]>;
  listAdminGithubLogins(): Promise<string[]>;
  findProjectPlacements(
    projectIds: readonly string[],
  ): Promise<Map<string, ProjectPlacement>>;
}

export const ACCESS_DIRECTORY = Symbol('AccessDirectory');

export function workspaceIdsWithRole(
  scope: AccessScope,
  roles?: readonly WorkspaceRole[],
): string[] {
  return scope.memberships
    .filter((grant) => !roles || roles.includes(grant.role))
    .map((grant) => grant.workspaceId);
}
