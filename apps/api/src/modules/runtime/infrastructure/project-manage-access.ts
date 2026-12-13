import { Inject, Injectable } from '@nestjs/common';

import {
  ACCESS_DIRECTORY,
  type AccessDirectoryPort,
} from '#kernel/ports/access-directory.port';
import {
  PROJECT_MANAGING_ROLES,
  PROJECT_OWNERSHIP,
  PROJECT_READING_ROLES,
  canManageProject,
  type ProjectOwnershipLookup,
} from '#kernel/ports/project-ownership.port';

@Injectable()
export class ProjectManageAccess {
  constructor(
    @Inject(PROJECT_OWNERSHIP)
    private readonly projectOwnership: ProjectOwnershipLookup,
    @Inject(ACCESS_DIRECTORY)
    private readonly accessDirectory: AccessDirectoryPort,
  ) {}

  canManage(projectId: string, userId: string): Promise<boolean> {
    return this.allows(projectId, userId, PROJECT_MANAGING_ROLES);
  }

  canRead(projectId: string, userId: string): Promise<boolean> {
    return this.allows(projectId, userId, PROJECT_READING_ROLES);
  }

  private async allows(
    projectId: string,
    userId: string,
    roles: typeof PROJECT_MANAGING_ROLES,
  ): Promise<boolean> {
    const [ownership, scope] = await Promise.all([
      this.projectOwnership.findOwnership(projectId),
      this.accessDirectory.resolveAccessScope(userId),
    ]);
    return canManageProject(ownership, scope, roles);
  }
}
