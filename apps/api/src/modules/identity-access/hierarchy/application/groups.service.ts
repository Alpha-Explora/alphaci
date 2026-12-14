import type {
  Group,
  GroupDeleteResponse,
  GroupRole,
} from '@alphaci/api-contracts';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { badRequest, forbidden } from '#kernel/http/coded-errors';
import { groupNotFound, memberNotFound } from './hierarchy.errors';

import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import { DatabaseService } from '#kernel/db/database.service';
import {
  WORKSPACE_DATA_CLEANUP,
  WORKSPACE_RUNTIME_DATA_CLEANUP,
  type WorkspaceDataCleanupPort,
} from '#kernel/ports/workspace-data-cleanup.port';
import {
  MemberDirectoryService,
  type DirectoryCaller,
  type DirectoryEntry,
} from '#modules/identity-access/directory/index.js';
import { AssignmentsRepository } from '../infrastructure/assignments.repository';
import { DeliveryProjectMembersRepository } from '../infrastructure/delivery-project-members.repository';
import { GithubSyncService } from './github-sync.service';
import { HierarchyAccessService } from './hierarchy-access.service';
import { HIERARCHY_EVENT_CODES } from '../domain/hierarchy.types';
import {
  GroupsRepository,
  type GroupMemberRecord,
} from '../infrastructure/groups.repository';
import type { UpdateGroupDto } from '../api/dto/update-group.dto';

function callerRole(access: {
  membership: { role: GroupRole } | null;
}): GroupRole {
  return access.membership?.role ?? 'admin';
}

@Injectable()
export class GroupsService {
  private readonly logger = new Logger(GroupsService.name);

  constructor(
    private readonly groupsRepository: GroupsRepository,
    private readonly accessService: HierarchyAccessService,
    private readonly assignmentsRepository: AssignmentsRepository,
    private readonly githubSyncService: GithubSyncService,
    private readonly directory: MemberDirectoryService,
    private readonly auditEventsService: AuditEventPublisher,
    private readonly databaseService: DatabaseService,
    @Inject(WORKSPACE_DATA_CLEANUP)
    private readonly workspaceDataCleanup: WorkspaceDataCleanupPort,
    private readonly projectMembersRepository: DeliveryProjectMembersRepository,
    @Inject(WORKSPACE_RUNTIME_DATA_CLEANUP)
    private readonly runtimeCleanup: WorkspaceDataCleanupPort,
  ) {}

  async createGroup(
    userId: string,
    input: { name: string; description?: string; businessUnit?: string },
  ): Promise<Group> {
    const appRole = await this.accessService.getAppRole(userId);
    if (
      appRole !== 'admin' &&
      appRole !== 'lead' &&
      !(await this.accessService.isPlatformAdmin(userId))
    ) {
      throw forbidden(
        'GROUP_CREATE_FORBIDDEN',
        'Only Leads and Admins can create groups',
      );
    }

    const group = await this.groupsRepository.createGroup({
      name: input.name,
      description: input.description ?? null,
      businessUnit: input.businessUnit ?? null,
      creatorUserId: userId,
    });

    await this.auditEventsService.recordProjectEvent({
      workspaceId: group.id,
      actorUserId: userId,
      eventCode: HIERARCHY_EVENT_CODES.groupCreated,
      message: `Group "${group.name}" created`,
      metadata: { groupId: group.id },
    });

    return { ...group, role: 'admin' };
  }

  async getMyGroups(userId: string): Promise<Group[]> {
    if (await this.accessService.isPlatformAdmin(userId)) {
      return this.groupsRepository.listAllGroups();
    }
    return this.groupsRepository.listForUser(userId);
  }

  async getGroup(groupId: string, userId: string): Promise<Group> {
    if (await this.accessService.isPlatformAdmin(userId)) {
      const group = await this.groupsRepository.findGroupById(groupId);
      if (!group) {
        throw groupNotFound();
      }
      return { ...group, role: 'admin' };
    }
    const membership = await this.accessService.assertGroupMembership(
      groupId,
      userId,
    );
    const group = await this.groupsRepository.findGroupById(groupId);
    if (!group) {
      throw groupNotFound();
    }
    return { ...group, role: membership.role };
  }

  async updateGroup(
    groupId: string,
    userId: string,
    dto: UpdateGroupDto,
  ): Promise<Group> {
    const access = await this.accessService.assertGroupManagerOrPlatformAdmin(
      groupId,
      userId,
      ['admin', 'delegated_lead'],
    );
    const group = await this.groupsRepository.updateGroup(groupId, dto);
    if (!group) {
      throw groupNotFound();
    }

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId: userId,
      eventCode: HIERARCHY_EVENT_CODES.groupUpdated,
      message: `Group "${group.name}" updated`,
      metadata: { groupId, changes: dto },
    });

    return { ...group, role: callerRole(access) };
  }

  async archiveGroup(groupId: string, userId: string): Promise<Group> {
    const access = await this.accessService.assertGroupManagerOrPlatformAdmin(
      groupId,
      userId,
      ['admin'],
    );
    const group = await this.groupsRepository.setArchiveStatus(
      groupId,
      'archived',
      userId,
    );
    if (!group) {
      throw groupNotFound();
    }

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId: userId,
      eventCode: HIERARCHY_EVENT_CODES.groupArchived,
      message: `Group "${group.name}" archived`,
      metadata: { groupId },
    });

    return { ...group, role: callerRole(access) };
  }

  async deleteGroup(
    groupId: string,
    userId: string,
  ): Promise<GroupDeleteResponse> {
    await this.accessService.assertGroupManagerOrPlatformAdmin(
      groupId,
      userId,
      ['admin'],
    );
    const group = await this.groupsRepository.findGroupById(groupId);
    if (!group) {
      throw groupNotFound();
    }

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId: userId,
      eventCode: HIERARCHY_EVENT_CODES.groupDeleted,
      message: `Group "${group.name}" deleted`,
      metadata: { groupId, name: group.name },
    });

    await this.runtimeCleanup.purgeWorkspace(groupId);
    const deleted = await this.groupsRepository.deleteGroup(groupId);
    if (!deleted) {
      throw groupNotFound();
    }

    try {
      await this.workspaceDataCleanup.purgeWorkspace(groupId);
    } catch (error) {
      this.logger.error(
        `Workspace ${groupId} deleted, but its QA checklists could not be removed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    return { id: groupId, deleted: true };
  }

  async reopenGroup(groupId: string, userId: string): Promise<Group> {
    const access = await this.accessService.assertGroupManagerOrPlatformAdmin(
      groupId,
      userId,
      ['admin'],
    );
    const group = await this.groupsRepository.setArchiveStatus(
      groupId,
      'active',
      userId,
    );
    if (!group) {
      throw groupNotFound();
    }

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId: userId,
      eventCode: HIERARCHY_EVENT_CODES.groupReopened,
      message: `Group "${group.name}" reopened`,
      metadata: { groupId },
    });

    return { ...group, role: callerRole(access) };
  }

  async transferManager(
    groupId: string,
    actingUserId: string,
    newManagerUserId: string,
  ): Promise<Group> {
    const group = await this.groupsRepository.findGroupById(groupId);
    if (!group) {
      throw groupNotFound();
    }
    const target = await this.groupsRepository.findActiveMembership(
      groupId,
      newManagerUserId,
    );
    if (!target) {
      throw badRequest(
        'GROUP_MANAGER_NOT_MEMBER',
        'The new manager must already be an active member of the Group',
      );
    }

    if (target.role !== 'admin') {
      throw badRequest(
        'GROUP_MANAGER_NOT_LEAD',
        'The new owner must be a Lead or an Admin',
      );
    }

    const transferred = await this.groupsRepository.transferOwner(
      groupId,
      newManagerUserId,
    );
    if (!transferred) {
      throw badRequest(
        'GROUP_MANAGER_NOT_MEMBER',
        'The new manager must already be an active member of the Group',
      );
    }

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId: actingUserId,
      eventCode: HIERARCHY_EVENT_CODES.groupManagerTransferred,
      message: `Group lead transferred to ${newManagerUserId}`,
      metadata: { groupId, newManagerUserId },
    });

    return { ...group, role: 'admin' };
  }

  async listMembers(
    groupId: string,
    userId: string,
  ): Promise<GroupMemberRecord[]> {
    if (!(await this.accessService.isPlatformAdmin(userId))) {
      await this.accessService.assertGroupMembership(groupId, userId);
    }
    return this.groupsRepository.listMembers(groupId);
  }

  async searchEligibleMembers(
    groupId: string,
    caller: DirectoryCaller,
    search: string,
  ): Promise<DirectoryEntry[]> {
    await this.accessService.assertGroupManagerOrPlatformAdmin(
      groupId,
      caller.userId,
    );
    return this.directory.listEligible(caller, {
      search,
      workspaceId: groupId,
    });
  }

  async removeMember(
    groupId: string,
    userId: string,
    memberId: string,
    reason?: string,
  ): Promise<GroupMemberRecord> {
    await this.accessService.assertGroupManagerOrPlatformAdmin(
      groupId,
      userId,
      ['admin', 'delegated_lead'],
    );
    const target = await this.groupsRepository.findMemberById(
      groupId,
      memberId,
    );
    if (!target) {
      throw memberNotFound();
    }

    const {
      member: removed,
      blockedLastOwner,
      alreadyRemoved,
      assignments,
    } = await this.databaseService.withTransaction(async (client) => {
      const removal = await this.groupsRepository.removeMemberGuardedWithClient(
        client,
        groupId,
        memberId,
        userId,
        reason,
      );
      if (
        removal.blockedLastOwner ||
        !removal.member ||
        removal.alreadyRemoved
      ) {
        return { ...removal, assignments: [] };
      }

      const cascade =
        await this.assignmentsRepository.listAssignedByUserWithinGroupWithClient(
          client,
          groupId,
          target.userId,
        );
      for (const assignment of cascade) {
        await this.githubSyncService.requestRevokeWithClient(
          client,
          assignment.id,
          userId,
        );
      }
      await this.projectMembersRepository.markRemovedForUserInGroupWithClient(
        client,
        groupId,
        target.userId,
      );

      return { ...removal, assignments: cascade };
    });
    if (blockedLastOwner) {
      throw badRequest(
        'GROUP_LAST_OWNER',
        'Group must keep at least one owner',
      );
    }
    if (!removed) {
      throw memberNotFound();
    }
    if (alreadyRemoved) return removed;

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId: userId,
      eventCode: HIERARCHY_EVENT_CODES.memberRemoved,
      message: target.login
        ? `@${target.login} removed from Group`
        : 'Member removed from Group',
      metadata: {
        groupId,
        memberId,
        targetUserId: target.userId,
        reason: reason ?? null,
        cascadedRevokeCount: assignments.length,
      },
    });

    return removed;
  }
}
