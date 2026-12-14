import { Injectable } from '@nestjs/common';
import { badRequest } from '#kernel/http/coded-errors';

import {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
import {
  MemberDirectoryService,
  type DirectoryCaller,
} from '#modules/identity-access/directory/index.js';
import {
  DeliveryProjectMembersService,
  type MemberGithubAccessOutcome,
} from './delivery-project-members.service';
import { HierarchyAccessService } from './hierarchy-access.service';
import {
  HIERARCHY_EVENT_CODES,
  type DeliveryProjectMemberKind,
} from '../domain/hierarchy.types';
import {
  GroupsRepository,
  type GroupMemberRecord,
} from '../infrastructure/groups.repository';

export interface AddedMemberProjectAccess extends MemberGithubAccessOutcome {
  deliveryProjectIds: string[];
  memberKind: DeliveryProjectMemberKind;
}

export type AddedGroupMember = GroupMemberRecord & {
  projectAccess?: AddedMemberProjectAccess;
};

@Injectable()
export class GroupMembersService {
  constructor(
    private readonly groupsRepository: GroupsRepository,
    private readonly accessService: HierarchyAccessService,
    private readonly auditEventsService: AuditEventPublisher,
    private readonly directory: MemberDirectoryService,
    private readonly notifications: NotificationEventPublisher,
    private readonly projectMembers: DeliveryProjectMembersService,
  ) {}

  async addMember(
    groupId: string,
    actor: DirectoryCaller,
    input: {
      userId: string;
      deliveryProjectIds?: readonly string[];
    },
  ): Promise<AddedGroupMember> {
    const actorUserId = actor.userId;
    await this.accessService.assertGroupManagerOrPlatformAdmin(
      groupId,
      actorUserId,
    );

    await this.directory.assertEligible(actor, input.userId);

    const existing = await this.groupsRepository.findActiveMembership(
      groupId,
      input.userId,
    );
    if (existing) {
      throw badRequest(
        'GROUP_MEMBER_ALREADY_ACTIVE',
        'User is already an active member of this Group',
      );
    }

    const deliveryProjectIds = [...(input.deliveryProjectIds ?? [])];
    const memberKind =
      deliveryProjectIds.length > 0
        ? await this.projectMembers.prepareJoinOnTeamAdd(
            groupId,
            input.userId,
            deliveryProjectIds,
          )
        : null;
    let joinedProjects: Awaited<
      ReturnType<DeliveryProjectMembersService['joinProjectsWithClient']>
    > = [];

    const added = await this.groupsRepository.addMemberDirect(
      groupId,
      input.userId,
      actorUserId,
      async (client, context) => {
        await this.notifications.recordInTransaction(client, {
          userId: input.userId,
          workspaceId: groupId,
          eventCode: HIERARCHY_EVENT_CODES.memberAdded,
          title: `You were added to ${context.groupName}`,
          body: `${context.actorLogin ? `@${context.actorLogin}` : 'A workspace lead'} added you to the team.`,
        });
        if (memberKind) {
          joinedProjects = await this.projectMembers.joinProjectsWithClient(
            client,
            {
              deliveryProjectIds,
              userId: input.userId,
              memberKind,
              actingUserId: actorUserId,
            },
          );
        }
      },
    );
    if (!added) {
      throw badRequest(
        'GROUP_MEMBER_ALREADY_ACTIVE',
        'User is already an active member of this Group',
      );
    }

    const members = await this.groupsRepository.listMembers(groupId);
    const member = members.find((row) => row.userId === input.userId);
    if (!member) {
      throw badRequest('GROUP_MEMBER_ADD_FAILED', 'Member could not be added');
    }

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId,
      eventCode: HIERARCHY_EVENT_CODES.memberAdded,
      message: 'Member added',
      metadata: { groupId, addedUserId: input.userId },
    });

    if (!memberKind) return member;
    await this.projectMembers.recordMembersAdded(
      groupId,
      actorUserId,
      input.userId,
      memberKind,
      joinedProjects,
    );
    return {
      ...member,
      projectAccess: {
        deliveryProjectIds,
        memberKind,
        ...this.projectMembers.githubAccessOutcome(
          joinedProjects.reduce(
            (total, project) => total + project.repositoriesQueued,
            0,
          ),
        ),
      },
    };
  }
}
