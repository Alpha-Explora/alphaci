import { Injectable } from '@nestjs/common';
import { forbidden } from '#kernel/http/coded-errors';
import {
  deliveryProjectNotFound,
  groupNotFound,
  repositoryNotFound,
  systemNotFound,
} from './hierarchy.errors';

import {
  type AppRole,
  PlatformAdminAccessService,
} from '#modules/identity-access/admin/index.js';
import {
  projectCreateForbidden,
  repositoryCreateForbidden,
} from '#kernel/rules/persona-access.errors';
import {
  canCreateProjectFolder,
  canCreateRepository,
} from '#kernel/rules/persona-access.rules';
import {
  AssignmentsRepository,
  type AssignmentRecord,
} from '../infrastructure/assignments.repository';
import { DeliveryProjectsRepository } from '../infrastructure/delivery-projects.repository';
import {
  type ActiveMembership,
  GroupsRepository,
} from '../infrastructure/groups.repository';
import type { GroupRole } from '../domain/hierarchy.types';
import {
  RepositoriesRepository,
  type RepositoryRecord,
} from '../infrastructure/repositories.repository';
import { SystemsRepository } from '../infrastructure/systems.repository';

const ROLE_RANK: Record<GroupRole, number> = {
  admin: 4,
  delegated_lead: 3,
  member: 2,
  viewer: 1,
};

@Injectable()
export class HierarchyAccessService {
  constructor(
    private readonly groupsRepository: GroupsRepository,
    private readonly systemsRepository: SystemsRepository,
    private readonly deliveryProjectsRepository: DeliveryProjectsRepository,
    private readonly repositoriesRepository: RepositoriesRepository,
    private readonly assignmentsRepository: AssignmentsRepository,
    private readonly platformAdminAccessService: PlatformAdminAccessService,
  ) {}

  async isPlatformAdmin(userId: string): Promise<boolean> {
    const role = await this.platformAdminAccessService.findRole(userId);
    if (role !== null) return true;
    return (
      (await this.platformAdminAccessService.findAppRole(userId)) === 'admin'
    );
  }

  async getAppRole(userId: string): Promise<AppRole> {
    return this.platformAdminAccessService.findAppRole(userId);
  }

  // global 'admin', via isPlatformAdmin) override the membership requirement.

  private async assertCanCreateProjectRole(userId: string): Promise<void> {
    if (await this.isPlatformAdmin(userId)) return;
    if (!canCreateProjectFolder(await this.getAppRole(userId))) {
      throw projectCreateForbidden();
    }
  }

  private async assertCanCreateRepositoryRole(userId: string): Promise<void> {
    if (await this.isPlatformAdmin(userId)) return;
    if (!canCreateRepository(await this.getAppRole(userId))) {
      throw repositoryCreateForbidden();
    }
  }

  async assertCanCreateInGroup(groupId: string, userId: string): Promise<void> {
    if (await this.isPlatformAdmin(userId)) {
      const group = await this.groupsRepository.findGroupById(groupId);
      if (!group) {
        throw groupNotFound();
      }
      return;
    }
    await this.assertGroupMembership(groupId, userId);
    await this.assertCanCreateProjectRole(userId);
    await this.assertCanCreateRepositoryRole(userId);
  }

  async assertCanCreateProjectInGroup(
    groupId: string,
    userId: string,
  ): Promise<void> {
    if (await this.isPlatformAdmin(userId)) {
      const group = await this.groupsRepository.findGroupById(groupId);
      if (!group) {
        throw groupNotFound();
      }
      return;
    }
    await this.assertGroupMembership(groupId, userId);
    await this.assertCanCreateProjectRole(userId);
  }

  async assertCanCreateUnderSystem(
    systemId: string,
    userId: string,
  ): Promise<{ groupId: string }> {
    const groupId = await this.systemsRepository.findGroupIdForSystem(systemId);
    if (!groupId) {
      throw systemNotFound();
    }
    if (!(await this.isPlatformAdmin(userId))) {
      await this.assertGroupMembership(groupId, userId);
      await this.assertCanCreateProjectRole(userId);
    }
    return { groupId };
  }

  async assertCanCreateUnderDeliveryProject(
    deliveryProjectId: string,
    userId: string,
  ): Promise<{ groupId: string }> {
    const groupId =
      await this.deliveryProjectsRepository.findGroupIdForDeliveryProject(
        deliveryProjectId,
      );
    if (!groupId) {
      throw deliveryProjectNotFound();
    }
    if (!(await this.isPlatformAdmin(userId))) {
      await this.assertGroupMembership(groupId, userId);
      await this.assertCanCreateRepositoryRole(userId);
    }
    return { groupId };
  }

  async assertGroupMembership(
    groupId: string,
    userId: string,
  ): Promise<ActiveMembership> {
    const membership = await this.groupsRepository.findActiveMembership(
      groupId,
      userId,
    );
    if (!membership) {
      throw groupNotFound();
    }
    return membership;
  }

  async assertGroupRole(
    groupId: string,
    userId: string,
    allowedRoles: GroupRole[],
  ): Promise<ActiveMembership> {
    const membership = await this.assertGroupMembership(groupId, userId);
    this.assertRoleRank(membership.role, allowedRoles);
    return membership;
  }

  async assertGroupManagerOrPlatformAdmin(
    groupId: string,
    userId: string,
    allowedRoles: GroupRole[] = ['admin', 'delegated_lead'],
  ): Promise<{
    viaPlatformAdmin: boolean;
    membership: ActiveMembership | null;
  }> {
    if (await this.isPlatformAdmin(userId)) {
      const group = await this.groupsRepository.findGroupById(groupId);
      if (!group) {
        throw groupNotFound();
      }
      return { viaPlatformAdmin: true, membership: null };
    }
    const membership = await this.assertGroupRole(
      groupId,
      userId,
      allowedRoles,
    );
    return { viaPlatformAdmin: false, membership };
  }

  async assertSystemMembership(
    systemId: string,
    userId: string,
  ): Promise<{ groupId: string }> {
    const groupId = await this.systemsRepository.findGroupIdForSystem(systemId);
    if (!groupId) {
      throw systemNotFound();
    }
    if (await this.isPlatformAdmin(userId)) {
      return { groupId };
    }
    await this.assertGroupMembership(groupId, userId);
    return { groupId };
  }

  async assertSystemManager(
    systemId: string,
    userId: string,
  ): Promise<{ groupId: string; viaPlatformAdmin: boolean }> {
    const groupId = await this.systemsRepository.findGroupIdForSystem(systemId);
    if (!groupId) {
      throw systemNotFound();
    }
    const { viaPlatformAdmin } = await this.assertGroupManagerOrPlatformAdmin(
      groupId,
      userId,
    );
    return { groupId, viaPlatformAdmin };
  }

  async assertDeliveryProjectMembership(
    deliveryProjectId: string,
    userId: string,
  ): Promise<{ groupId: string }> {
    const groupId =
      await this.deliveryProjectsRepository.findGroupIdForDeliveryProject(
        deliveryProjectId,
      );
    if (!groupId) {
      throw deliveryProjectNotFound();
    }
    if (await this.isPlatformAdmin(userId)) {
      return { groupId };
    }
    await this.assertGroupMembership(groupId, userId);
    return { groupId };
  }

  async assertDeliveryProjectManager(
    deliveryProjectId: string,
    userId: string,
  ): Promise<{ groupId: string; viaPlatformAdmin: boolean }> {
    const groupId =
      await this.deliveryProjectsRepository.findGroupIdForDeliveryProject(
        deliveryProjectId,
      );
    if (!groupId) {
      throw deliveryProjectNotFound();
    }
    const { viaPlatformAdmin } = await this.assertGroupManagerOrPlatformAdmin(
      groupId,
      userId,
    );
    return { groupId, viaPlatformAdmin };
  }

  async assertRepositoryManagerOrPlatformAdmin(
    repositoryId: string,
    userId: string,
  ): Promise<{ groupId: string; viaPlatformAdmin: boolean }> {
    const groupId =
      await this.repositoriesRepository.findGroupIdForRepository(repositoryId);
    if (!groupId) {
      throw repositoryNotFound();
    }
    const { viaPlatformAdmin } = await this.assertGroupManagerOrPlatformAdmin(
      groupId,
      userId,
    );
    return { groupId, viaPlatformAdmin };
  }

  async assertActiveRepositoryAssignment(
    repositoryId: string,
    userId: string,
  ): Promise<AssignmentRecord> {
    const repository = await this.repositoriesRepository.findById(repositoryId);
    if (!repository || repository.status !== 'active') {
      throw repositoryNotFound();
    }
    const assignment =
      await this.assignmentsRepository.findActiveForUserAndRepository(
        repositoryId,
        userId,
      );
    if (!assignment) {
      throw repositoryNotFound();
    }
    return assignment;
  }

  async assertRepositoryVisible(
    repositoryId: string,
    userId: string,
  ): Promise<{
    repository: RepositoryRecord;
    viaManager: boolean;
    viaPlatformAdmin: boolean;
  }> {
    const repository = await this.repositoriesRepository.findById(repositoryId);
    if (!repository) {
      throw repositoryNotFound();
    }

    if (await this.isPlatformAdmin(userId)) {
      return { repository, viaManager: true, viaPlatformAdmin: true };
    }

    const membership = await this.groupsRepository.findActiveMembership(
      repository.groupId,
      userId,
    );
    if (membership && ROLE_RANK[membership.role] >= ROLE_RANK.delegated_lead) {
      return { repository, viaManager: true, viaPlatformAdmin: false };
    }

    const assignment =
      await this.assignmentsRepository.findActiveForUserAndRepository(
        repositoryId,
        userId,
      );
    if (!assignment) {
      throw repositoryNotFound();
    }
    return { repository, viaManager: false, viaPlatformAdmin: false };
  }

  private assertRoleRank(role: GroupRole, allowedRoles: GroupRole[]): void {
    const minimumRank = Math.min(
      ...allowedRoles.map((allowed) => ROLE_RANK[allowed]),
    );
    if (ROLE_RANK[role] < minimumRank) {
      throw forbidden('GROUP_ROLE_INSUFFICIENT', 'Insufficient group role');
    }
  }
}
