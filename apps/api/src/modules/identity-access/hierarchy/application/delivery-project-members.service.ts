import { Inject, Injectable, Logger } from '@nestjs/common';
import { badRequest, notFound, unavailable } from '#kernel/http/coded-errors';
import { deliveryProjectNotFound } from './hierarchy.errors';
import { ConfigService } from '@nestjs/config';
import type { PoolClient } from 'pg';

import type { AppConfig } from '#kernel/config/app.config';
import { DatabaseService } from '#kernel/db/database.service';
import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import {
  APP_ROLE_LOOKUP,
  type AppRoleLookup,
} from '#kernel/ports/app-role.port';
import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import { canBeAssignedRepository } from '#kernel/rules/persona-access.rules';
import {
  HIERARCHY_EVENT_CODES,
  type DeliveryProjectMemberKind,
} from '../domain/hierarchy.types';
import { AssignmentsRepository } from '../infrastructure/assignments.repository';
import { DeliveryProjectMembersRepository } from '../infrastructure/delivery-project-members.repository';
import type { DeliveryProjectMemberRecord } from '../infrastructure/delivery-project-members.repository';
import { DeliveryProjectsRepository } from '../infrastructure/delivery-projects.repository';
import { GroupsRepository } from '../infrastructure/groups.repository';
import { RepositoriesRepository } from '../infrastructure/repositories.repository';
import type { AddDeliveryProjectMemberDto } from '../api/dto/add-delivery-project-member.dto';
import { GithubSyncService } from './github-sync.service';
import { HierarchyAccessService } from './hierarchy-access.service';

export interface MemberGithubAccessOutcome {
  syncMode: 'live' | 'stub';
  repositoriesQueued: number;
}

export interface MoveAccessPerson {
  assignmentId: string;
  userId: string;
  login: string | null;
  name: string | null;
}

export interface DeliveryProjectMemberChange {
  member: DeliveryProjectMemberRecord;
  githubAccess: MemberGithubAccessOutcome;
}

export function memberKindForRole(
  role: PlatformAppRole | undefined,
): DeliveryProjectMemberKind | null {
  if (role === 'member') return 'developer';
  if (role === 'qa') return 'qa';
  return null;
}

@Injectable()
export class DeliveryProjectMembersService {
  private readonly logger = new Logger(DeliveryProjectMembersService.name);

  constructor(
    private readonly membersRepository: DeliveryProjectMembersRepository,
    private readonly deliveryProjectsRepository: DeliveryProjectsRepository,
    private readonly repositoriesRepository: RepositoriesRepository,
    private readonly assignmentsRepository: AssignmentsRepository,
    private readonly groupsRepository: GroupsRepository,
    private readonly githubSyncService: GithubSyncService,
    private readonly accessService: HierarchyAccessService,
    private readonly databaseService: DatabaseService,
    private readonly configService: ConfigService,
    private readonly auditEventsService: AuditEventPublisher,
    @Inject(APP_ROLE_LOOKUP)
    private readonly appRoleLookup: AppRoleLookup,
  ) {}

  async listMembers(
    deliveryProjectId: string,
    userId: string,
  ): Promise<{ items: DeliveryProjectMemberRecord[] }> {
    await this.accessService.assertDeliveryProjectManager(
      deliveryProjectId,
      userId,
    );
    return {
      items: await this.membersRepository.listActive(deliveryProjectId),
    };
  }

  async addMember(
    deliveryProjectId: string,
    actingUserId: string,
    dto: AddDeliveryProjectMemberDto,
  ): Promise<DeliveryProjectMemberChange> {
    const { groupId } = await this.accessService.assertDeliveryProjectManager(
      deliveryProjectId,
      actingUserId,
    );
    await this.assertProjectsOpenInTeam(groupId, [deliveryProjectId]);

    const membership = await this.groupsRepository.findActiveMembership(
      groupId,
      dto.userId,
    );
    if (!membership) {
      throw badRequest(
        'PROJECT_MEMBER_NOT_IN_TEAM',
        "The person must be an active member of the Project's team.",
      );
    }
    const memberKind = await this.memberKindOrThrow(dto.userId);

    const live = this.isLive();
    const joined = await this.databaseService.withTransaction(
      async (client) => {
        const [joined] = await this.joinProjectsWithClient(client, {
          deliveryProjectIds: [deliveryProjectId],
          userId: dto.userId,
          memberKind,
          actingUserId,
        });
        if (!joined) throw new Error('Project membership was not written');
        return joined;
      },
    );

    await this.recordMembersAdded(
      groupId,
      actingUserId,
      dto.userId,
      memberKind,
      [joined],
    );

    return {
      member: joined.member,
      githubAccess: this.outcome(live, joined.repositoriesQueued),
    };
  }

  async prepareJoinOnTeamAdd(
    groupId: string,
    userId: string,
    deliveryProjectIds: readonly string[],
  ): Promise<DeliveryProjectMemberKind | null> {
    await this.assertProjectsOpenInTeam(groupId, deliveryProjectIds);
    return memberKindForRole(await this.appRoleLookup.findAppRole(userId));
  }

  async joinProjectsWithClient(
    client: Pick<PoolClient, 'query'>,
    input: {
      deliveryProjectIds: readonly string[];
      userId: string;
      memberKind: DeliveryProjectMemberKind;
      actingUserId: string;
    },
  ): Promise<
    Array<{
      deliveryProjectId: string;
      member: DeliveryProjectMemberRecord;
      changed: boolean;
      repositoriesQueued: number;
    }>
  > {
    const live = this.isLive();
    const joined = [];
    for (const deliveryProjectId of input.deliveryProjectIds) {
      const { member, changed } =
        await this.membersRepository.upsertActiveWithClient(client, {
          deliveryProjectId,
          userId: input.userId,
          memberKind: input.memberKind,
          addedBy: input.actingUserId,
        });
      const repositoriesQueued =
        changed && input.memberKind === 'developer' && live
          ? await this.grantDeveloperOnProjectRepositoriesWithClient(
              client,
              deliveryProjectId,
              input.userId,
              input.actingUserId,
            )
          : 0;
      joined.push({ deliveryProjectId, member, changed, repositoriesQueued });
    }
    return joined;
  }

  async recordMembersAdded(
    groupId: string,
    actingUserId: string,
    targetUserId: string,
    memberKind: DeliveryProjectMemberKind,
    joined: ReadonlyArray<{
      deliveryProjectId: string;
      member: DeliveryProjectMemberRecord;
      changed: boolean;
      repositoriesQueued: number;
    }>,
  ): Promise<void> {
    for (const {
      deliveryProjectId,
      member,
      changed,
      repositoriesQueued,
    } of joined) {
      if (!changed) continue;
      await this.auditEventsService.recordProjectEvent({
        workspaceId: groupId,
        actorUserId: actingUserId,
        eventCode: HIERARCHY_EVENT_CODES.deliveryProjectMemberAdded,
        message: member.login
          ? `@${member.login} added to Project (${memberKind})`
          : `Project member added (${memberKind})`,
        metadata: {
          deliveryProjectId,
          targetUserId,
          memberKind,
          repositoriesQueued,
        },
      });
    }
  }

  githubAccessOutcome(repositoriesQueued: number): MemberGithubAccessOutcome {
    return this.outcome(this.isLive(), repositoriesQueued);
  }

  private async assertProjectsOpenInTeam(
    groupId: string,
    deliveryProjectIds: readonly string[],
  ): Promise<void> {
    const projects = new Map(
      (await this.deliveryProjectsRepository.findByIds(deliveryProjectIds)).map(
        (project) => [project.id, project],
      ),
    );
    for (const deliveryProjectId of deliveryProjectIds) {
      const project = projects.get(deliveryProjectId);
      if (project?.groupId !== groupId) {
        throw deliveryProjectNotFound();
      }
      if (project.status !== 'active') {
        throw badRequest(
          'PROJECT_ARCHIVED',
          `The Project "${project.name}" is archived and cannot take new members.`,
        );
      }
    }
  }

  private async memberKindOrThrow(
    userId: string,
  ): Promise<DeliveryProjectMemberKind> {
    const memberKind = memberKindForRole(
      await this.appRoleLookup.findAppRole(userId),
    );
    if (!memberKind) {
      throw badRequest(
        'PROJECT_MEMBER_ROLE_NOT_ALLOWED',
        'Only Developers and the QA Team are added to a Project; leads and admins already see every Project of the team.',
      );
    }
    return memberKind;
  }

  async removeMember(
    deliveryProjectId: string,
    actingUserId: string,
    targetUserId: string,
  ): Promise<DeliveryProjectMemberChange> {
    const { groupId } = await this.accessService.assertDeliveryProjectManager(
      deliveryProjectId,
      actingUserId,
    );
    const { member, queued } = await this.databaseService.withTransaction(
      async (client) => {
        const removed = await this.membersRepository.markRemovedWithClient(
          client,
          deliveryProjectId,
          targetUserId,
        );
        if (!removed) {
          throw notFound(
            'PROJECT_MEMBER_NOT_FOUND',
            'That person is not a member of this Project.',
          );
        }
        let count = 0;
        if (removed.memberKind === 'developer') {
          const assignments =
            await this.assignmentsRepository.listAssignedForUserInDeliveryProjectWithClient(
              client,
              deliveryProjectId,
              targetUserId,
            );
          for (const assignment of assignments) {
            if (assignment.repositoryCreatedBy === targetUserId) continue;
            await this.githubSyncService.requestRevokeWithClient(
              client,
              assignment.assignmentId,
              actingUserId,
            );
            count += 1;
          }
        }
        return { member: removed, queued: count };
      },
    );

    await this.auditEventsService.recordProjectEvent({
      workspaceId: groupId,
      actorUserId: actingUserId,
      eventCode: HIERARCHY_EVENT_CODES.deliveryProjectMemberRemoved,
      message: `Project member removed (${member.memberKind})`,
      metadata: {
        deliveryProjectId,
        targetUserId,
        memberKind: member.memberKind,
        repositoriesQueued: queued,
      },
    });

    return { member, githubAccess: this.outcome(this.isLive(), queued) };
  }

  async resyncDevelopers(
    deliveryProjectId: string,
    actingUserId: string,
  ): Promise<
    { items: DeliveryProjectMemberRecord[] } & MemberGithubAccessOutcome
  > {
    const { groupId } = await this.accessService.assertDeliveryProjectManager(
      deliveryProjectId,
      actingUserId,
    );
    if (!this.isLive()) {
      throw unavailable(
        'GITHUB_SYNC_DISABLED',
        'Repository access is unavailable until live GitHub synchronization is enabled',
      );
    }
    const queued = await this.databaseService.withTransaction(
      async (client) => {
        const developerIds =
          await this.membersRepository.listActiveDeveloperUserIdsWithClient(
            client,
            deliveryProjectId,
          );
        let count = 0;
        for (const developerId of developerIds) {
          if (!(await this.canReceiveGrant(groupId, developerId))) continue;
          count += await this.grantDeveloperOnProjectRepositoriesWithClient(
            client,
            deliveryProjectId,
            developerId,
            actingUserId,
          );
        }
        return count;
      },
    );
    return {
      items: await this.membersRepository.listActive(deliveryProjectId),
      syncMode: 'live',
      repositoriesQueued: queued,
    };
  }

  async listAccessLostOnMove(input: {
    repositoryId: string;
    createdBy: string | null;
    targetDeliveryProjectId: string;
  }): Promise<MoveAccessPerson[]> {
    if (!this.isLive()) return [];
    if (
      !(await this.repositoriesRepository.isCreatedByAlphaci(
        input.repositoryId,
      ))
    ) {
      return [];
    }
    const [assigned, targetMembers] = await Promise.all([
      this.assignmentsRepository.listAssignedPeopleForRepository(
        input.repositoryId,
      ),
      this.membersRepository.listActive(input.targetDeliveryProjectId),
    ]);
    const keeps = new Set(
      targetMembers
        .filter((member) => member.memberKind === 'developer')
        .map((member) => member.userId),
    );
    if (input.createdBy) keeps.add(input.createdBy);
    return assigned.filter((person) => !keeps.has(person.userId));
  }

  async moveRepositoryRevokingAccess(input: {
    repositoryId: string;
    fromDeliveryProjectId: string;
    toDeliveryProjectId: string;
    revoke: readonly MoveAccessPerson[];
    actingUserId: string;
  }): Promise<boolean> {
    return this.databaseService.withTransaction(async (client) => {
      const moved =
        await this.repositoriesRepository.moveToDeliveryProjectWithClient(
          client,
          input.repositoryId,
          input.fromDeliveryProjectId,
          input.toDeliveryProjectId,
        );
      if (!moved) return false;
      for (const person of input.revoke) {
        await this.githubSyncService.requestRevokeWithClient(
          client,
          person.assignmentId,
          input.actingUserId,
        );
      }
      return true;
    });
  }

  async grantForRepository(input: {
    repositoryId: string;
    deliveryProjectId: string;
    creatorUserId?: string | null;
    assignedBy: string;
  }): Promise<number> {
    if (!this.isLive()) return 0;
    if (
      !(await this.repositoriesRepository.isCreatedByAlphaci(
        input.repositoryId,
      ))
    ) {
      return 0;
    }
    const groupId =
      await this.deliveryProjectsRepository.findGroupIdForDeliveryProject(
        input.deliveryProjectId,
      );
    if (!groupId) return 0;

    const queued = await this.databaseService.withTransaction(
      async (client) => {
        const targets = new Set(
          await this.membersRepository.listActiveDeveloperUserIdsWithClient(
            client,
            input.deliveryProjectId,
          ),
        );
        if (input.creatorUserId) targets.add(input.creatorUserId);

        let count = 0;
        for (const userId of targets) {
          if (!(await this.canReceiveGrant(groupId, userId))) continue;
          const live =
            await this.assignmentsRepository.listLiveRepositoryIdsForUserWithClient(
              client,
              userId,
              [input.repositoryId],
            );
          if (live.has(input.repositoryId)) continue;
          await this.githubSyncService.createAssignmentAndRequestGrantWithClient(
            client,
            {
              repositoryId: input.repositoryId,
              userId,
              assignedBy: input.assignedBy,
            },
          );
          count += 1;
        }
        return count;
      },
    );

    if (queued > 0) {
      await this.auditEventsService.recordProjectEvent({
        workspaceId: groupId,
        actorUserId: input.assignedBy,
        eventCode: HIERARCHY_EVENT_CODES.assignmentRequested,
        message: 'Repository access requested for the Project members',
        metadata: {
          repositoryId: input.repositoryId,
          deliveryProjectId: input.deliveryProjectId,
          assignmentsQueued: queued,
        },
      });
    }
    return queued;
  }

  async grantForNewRepositoryBestEffort(
    input: Parameters<DeliveryProjectMembersService['grantForRepository']>[0],
  ): Promise<void> {
    try {
      await this.grantForRepository(input);
    } catch (error) {
      this.logger.warn(
        `Could not queue Project member access for repository ${input.repositoryId}: ${
          error instanceof Error ? error.message : JSON.stringify(error)
        }. Run POST /delivery-projects/${input.deliveryProjectId}/members/sync to retry.`,
      );
    }
  }

  private async grantDeveloperOnProjectRepositoriesWithClient(
    client: Pick<PoolClient, 'query'>,
    deliveryProjectId: string,
    developerUserId: string,
    assignedBy: string,
  ): Promise<number> {
    const repositories =
      await this.repositoriesRepository.listActiveForGrantWithClient(
        client,
        deliveryProjectId,
      );
    const live =
      await this.assignmentsRepository.listLiveRepositoryIdsForUserWithClient(
        client,
        developerUserId,
        repositories.map((repository) => repository.id),
      );
    let count = 0;
    for (const repository of repositories) {
      if (live.has(repository.id)) continue;
      await this.githubSyncService.createAssignmentAndRequestGrantWithClient(
        client,
        { repositoryId: repository.id, userId: developerUserId, assignedBy },
      );
      count += 1;
    }
    return count;
  }

  private async canReceiveGrant(
    groupId: string,
    userId: string,
  ): Promise<boolean> {
    const membership = await this.groupsRepository.findActiveMembership(
      groupId,
      userId,
    );
    if (!membership) return false;
    const role = await this.appRoleLookup.findAppRole(userId);
    return Boolean(role) && canBeAssignedRepository(role);
  }

  private isLive(): boolean {
    return (
      this.configService.getOrThrow<AppConfig>('app').hierarchy
        .githubSyncMode === 'live'
    );
  }

  private outcome(live: boolean, queued: number): MemberGithubAccessOutcome {
    return {
      syncMode: live ? 'live' : 'stub',
      repositoriesQueued: queued,
    };
  }
}
