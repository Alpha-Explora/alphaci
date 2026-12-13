import { Injectable } from '@nestjs/common';

import type {
  AccessDirectoryPort,
  AccessScope,
  DirectoryUser,
  ProjectPlacement,
} from '#kernel/ports/access-directory.port';
import type { AppRoleLookup } from '#kernel/ports/app-role.port';
import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import type { SpecialAccess } from '#kernel/rules/special-access.rules';
import { AccessDirectoryRepository } from './access-directory.repository';

@Injectable()
export class AccessDirectoryService
  implements AccessDirectoryPort, AppRoleLookup
{
  constructor(private readonly repository: AccessDirectoryRepository) {}

  resolveAccessScope(userId: string): Promise<AccessScope> {
    return this.repository.resolveAccessScope(userId);
  }

  findAppRole(userId: string): Promise<PlatformAppRole> {
    return this.repository.findEffectiveAppRole(userId);
  }

  findEffectiveAppRole(userId: string): Promise<PlatformAppRole> {
    return this.repository.findEffectiveAppRole(userId);
  }

  findSpecialAccess(userId: string): Promise<SpecialAccess[]> {
    return this.repository.findSpecialAccess(userId);
  }

  findUsers(userIds: readonly string[]): Promise<DirectoryUser[]> {
    return this.repository.findUsers(userIds);
  }

  findUserIdsByLogin(logins: readonly string[]): Promise<Map<string, string>> {
    return this.repository.findUserIdsByLogin(logins);
  }

  listActiveWorkspaceMembers(workspaceId: string): Promise<DirectoryUser[]> {
    return this.repository.listActiveWorkspaceMembers(workspaceId);
  }

  listAdminGithubLogins(): Promise<string[]> {
    return this.repository.listAdminGithubLogins();
  }

  findProjectPlacements(
    projectIds: readonly string[],
  ): Promise<Map<string, ProjectPlacement>> {
    return this.repository.findProjectPlacements(projectIds);
  }
}
