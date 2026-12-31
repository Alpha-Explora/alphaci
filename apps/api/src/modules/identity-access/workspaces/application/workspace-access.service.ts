import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  WorkspacesRepository,
  type WorkspaceMembership,
  type WorkspaceRole,
} from '../infrastructure/workspaces.repository';
import type { WorkspaceAccessPort } from '#kernel/ports/workspaces.port';
import {
  ACCESS_DIRECTORY,
  type AccessDirectoryPort,
} from '#kernel/ports/access-directory.port';
import {
  PROJECT_OWNERSHIP,
  type ProjectOwnershipLookup,
} from '#kernel/ports/project-ownership.port';

const ROLE_RANK: Record<WorkspaceRole, number> = {
  admin: 4,
  delegated_lead: 3,
  member: 2,
  viewer: 1,
};

@Injectable()
export class WorkspaceAccessService implements WorkspaceAccessPort {
  constructor(
    private readonly repository: WorkspacesRepository,
    @Inject(PROJECT_OWNERSHIP)
    private readonly projectOwnership: ProjectOwnershipLookup,
    @Inject(ACCESS_DIRECTORY)
    private readonly directory: Pick<AccessDirectoryPort, 'resolveAccessScope'>,
  ) {}

  async assertWorkspaceRole(
    workspaceId: string,
    userId: string,
    allowedRoles: WorkspaceRole[],
  ): Promise<WorkspaceMembership> {
    const membership = await this.membershipOf(workspaceId, userId);
    if (!membership) {
      throw new NotFoundException('Workspace not found');
    }
    this.assertRole(membership.role, allowedRoles);
    return membership;
  }

  async assertProjectRole(
    projectId: string,
    userId: string,
    allowedRoles: WorkspaceRole[],
  ): Promise<WorkspaceMembership | null> {
    const ownership = await this.projectOwnership.findOwnership(projectId);
    const membership = ownership?.workspaceId
      ? await this.membershipOf(ownership.workspaceId, userId)
      : null;
    if (!membership) {
      return null;
    }
    this.assertRole(membership.role, allowedRoles);
    return membership;
  }

  private async membershipOf(
    workspaceId: string,
    userId: string,
  ): Promise<WorkspaceMembership | null> {
    const membership = await this.repository.findMembership(
      workspaceId,
      userId,
    );
    if (membership) return membership;
    const { platformAdmin } = await this.directory.resolveAccessScope(userId);
    return platformAdmin && (await this.repository.isTeam(workspaceId))
      ? { workspaceId, userId, role: 'admin' }
      : null;
  }

  private assertRole(role: WorkspaceRole, allowedRoles: WorkspaceRole[]): void {
    const minimumRank = Math.min(
      ...allowedRoles.map((allowed) => ROLE_RANK[allowed]),
    );
    if (ROLE_RANK[role] < minimumRank) {
      throw new ForbiddenException('Insufficient workspace role');
    }
  }
}
