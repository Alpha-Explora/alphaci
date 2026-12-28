import type {
  AdminAccessLogResponse,
  AdminUserDetail,
  AdminUserErrorsResponse,
  AdminUsersPage,
} from '@alphaci/api-contracts';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Inject, Logger } from '@nestjs/common';
import type { SpecialAccessResponse } from '@alphaci/api-contracts';
import { forbidden, notFound } from '#kernel/http/coded-errors';
import {
  AUDIT_SECURITY_PORT,
  USER_ACTIVITY_LOG,
  type AuditSecurityPort,
  type UserActivityLogPort,
} from '#kernel/ports/audit.port';
import {
  FEEDBACK_PORT,
  type FeedbackPort,
  type FeedbackRecord,
  type FeedbackStatus,
} from '#kernel/ports/feedback.port';
import {
  NOTIFICATION_SWITCH,
  type NotificationSwitch,
  type NotificationSwitchPort,
} from '#kernel/ports/notification-switch.port';
import {
  parseSpecialAccess,
  type SpecialAccess,
} from '#kernel/rules/special-access.rules';
import {
  USER_PIPELINE_FOOTPRINT,
  USER_PROJECT_FOOTPRINT,
  USER_SUBSCRIPTION_LOOKUP,
  type UserPipelineFootprintPort,
  type UserProjectFootprintPort,
  type UserSubscriptionLookup,
} from '#kernel/ports/user-footprint.port';
import {
  AdminRepository,
  type AdminUserRow,
  type ListUsersOptions,
} from '../infrastructure/admin.repository';
import {
  PlatformAdminsRepository,
  type AppRole,
  type PlatformAdminRecord,
  type PlatformRole,
} from '../infrastructure/platform-admins.repository';
import {
  toAdminUserDetail,
  toAdminUserListItem,
  type AdminUserCounts,
} from './admin-user.view';

const DEFAULT_PAGE_SIZE = 25;
const NO_COUNTS: AdminUserCounts = { projectCount: 0, errorCount: 0 };

export type { AdminUsersPage };

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly adminRepository: AdminRepository,
    private readonly platformAdminsRepository: PlatformAdminsRepository,
    @Inject(AUDIT_SECURITY_PORT)
    private readonly auditEventsService: AuditSecurityPort,
    @Inject(FEEDBACK_PORT)
    private readonly feedbackService: FeedbackPort,
    @Inject(USER_PROJECT_FOOTPRINT)
    private readonly projectFootprint: UserProjectFootprintPort,
    @Inject(USER_PIPELINE_FOOTPRINT)
    private readonly pipelineFootprint: UserPipelineFootprintPort,
    @Inject(USER_SUBSCRIPTION_LOOKUP)
    private readonly subscriptions: UserSubscriptionLookup,
    @Inject(USER_ACTIVITY_LOG)
    private readonly activityLog: UserActivityLogPort,
    @Inject(NOTIFICATION_SWITCH)
    private readonly notificationSwitch: NotificationSwitchPort,
  ) {}

  async listUsers(
    actorId: string,
    query: {
      search?: string | undefined;
      limit?: number | undefined;
      offset?: number | undefined;
    },
  ): Promise<AdminUsersPage> {
    const options: ListUsersOptions = {
      limit: query.limit ?? DEFAULT_PAGE_SIZE,
      offset: query.offset ?? 0,
      ...(query.search !== undefined && { search: query.search }),
    };

    const [rows, total] = await Promise.all([
      this.adminRepository.listUsers(options),
      this.adminRepository.countUsers(options.search),
    ]);

    await this.audit(actorId, 'admin.users.listed', 'Admin listed users', {
      search: options.search ?? null,
      returned: rows.length,
    });

    const counts = await this.countsFor(rows);
    return {
      items: rows.map((row) =>
        toAdminUserListItem(row, counts.get(row.id) ?? NO_COUNTS),
      ),
      total,
      limit: options.limit,
      offset: options.offset,
    };
  }

  async getUserDetail(
    actorId: string,
    targetUserId: string,
  ): Promise<AdminUserDetail> {
    const row = await this.adminRepository.findUserById(targetUserId);
    if (!row) {
      throw new NotFoundException('User not found');
    }

    const [
      counts,
      subscription,
      projects,
      workflows,
      recentErrors,
      recentActivity,
    ] = await Promise.all([
      this.countsFor([row]),
      this.subscriptions.findLatestSubscription(targetUserId),
      this.projectFootprint.listOwnedProjects(targetUserId, 100),
      this.projectFootprint.listGeneratedWorkflows(targetUserId, 100),
      this.pipelineFootprint.listFailedRuns(targetUserId, 25),
      this.activityLog.listActorEvents(targetUserId, 25),
    ]);

    await this.audit(actorId, 'admin.user.viewed', 'Admin viewed user detail', {
      targetUserId,
    });

    return toAdminUserDetail(row, counts.get(row.id) ?? NO_COUNTS, {
      subscription,
      projects,
      workflows,
      recentErrors,
      recentActivity,
    });
  }

  async getUserErrors(
    actorId: string,
    targetUserId: string,
  ): Promise<AdminUserErrorsResponse> {
    const exists = await this.adminRepository.findUserById(targetUserId);
    if (!exists) {
      throw new NotFoundException('User not found');
    }
    const errors = await this.pipelineFootprint.listFailedRuns(
      targetUserId,
      100,
    );
    await this.audit(
      actorId,
      'admin.user.errors_viewed',
      'Admin viewed user errors',
      { targetUserId, count: errors.length },
    );
    return { items: errors };
  }

  async listAdmins(): Promise<PlatformAdminRecord[]> {
    return this.platformAdminsRepository.list();
  }

  async grantRole(
    actorId: string,
    targetUserId: string,
    role: PlatformRole,
  ): Promise<void> {
    if (actorId === targetUserId) {
      throw new BadRequestException('You cannot change your own platform role');
    }
    const target = await this.adminRepository.findUserById(targetUserId);
    if (!target) {
      throw new NotFoundException('User not found');
    }

    await this.platformAdminsRepository.grant(targetUserId, role, actorId);
    await this.audit(
      actorId,
      'admin.role.granted',
      'Admin granted platform role',
      {
        targetUserId,
        role,
      },
    );
  }

  async revokeRole(actorId: string, targetUserId: string): Promise<void> {
    if (actorId === targetUserId) {
      throw new BadRequestException('You cannot revoke your own platform role');
    }
    const role = await this.platformAdminsRepository.findRole(targetUserId);
    if (role === null) {
      throw new NotFoundException('User is not a platform admin');
    }
    if (role === 'super_admin') {
      const superAdmins =
        await this.platformAdminsRepository.countSuperAdmins();
      if (superAdmins <= 1) {
        throw new BadRequestException(
          'Cannot revoke the last remaining super-admin',
        );
      }
    }

    await this.platformAdminsRepository.revoke(targetUserId);
    await this.audit(
      actorId,
      'admin.role.revoked',
      'Admin revoked platform role',
      {
        targetUserId,
      },
    );
  }

  async setAppRole(
    actorId: string,
    targetUserId: string,
    role: AppRole,
  ): Promise<void> {
    if (actorId === targetUserId && role !== 'admin') {
      throw new BadRequestException('You cannot remove your own Admin role');
    }
    const target = await this.adminRepository.findUserById(targetUserId);
    if (!target) {
      throw new NotFoundException('User not found');
    }

    const [actorPlatformRole, targetCurrentRole] = await Promise.all([
      this.platformAdminsRepository.findRole(actorId),
      this.platformAdminsRepository.findAppRole(targetUserId),
    ]);

    const involvesAdminTier = role === 'admin' || targetCurrentRole === 'admin';
    if (involvesAdminTier && actorPlatformRole !== 'super_admin') {
      throw new ForbiddenException(
        'Only the super-admin can change Admin-level roles.',
      );
    }

    await this.platformAdminsRepository.setAppRole(targetUserId, role);
    await this.audit(actorId, 'admin.app_role.set', 'Admin set global role', {
      targetUserId,
      role,
      pinned: true,
    });
  }

  async setSpecialAccess(
    actorId: string,
    targetUserId: string,
    access: SpecialAccess[],
  ): Promise<SpecialAccessResponse> {
    const target = await this.adminRepository.findUserById(targetUserId);
    if (!target) {
      throw notFound('USER_NOT_FOUND', 'User not found');
    }
    const next = parseSpecialAccess(access);
    const [actorPlatformRole, current] = await Promise.all([
      this.platformAdminsRepository.findRole(actorId),
      this.platformAdminsRepository.findSpecialAccess(targetUserId),
    ]);
    const touchesOverride =
      next.includes('deployment_override') !==
      current.includes('deployment_override');
    if (touchesOverride && actorPlatformRole !== 'super_admin') {
      throw forbidden(
        'DEPLOYMENT_OVERRIDE_GRANT_FORBIDDEN',
        'Only the super-admin can grant or remove deployment override.',
      );
    }
    await this.platformAdminsRepository.setSpecialAccess(targetUserId, next);
    await this.audit(
      actorId,
      'admin.special_access.set',
      'Admin set special access',
      { targetUserId, previous: current, specialAccess: next },
    );
    return { specialAccess: next };
  }

  async resetAppRoleToGithub(
    actorId: string,
    targetUserId: string,
  ): Promise<void> {
    const target = await this.adminRepository.findUserById(targetUserId);
    if (!target) {
      throw new NotFoundException('User not found');
    }

    const [actorPlatformRole, targetCurrentRole] = await Promise.all([
      this.platformAdminsRepository.findRole(actorId),
      this.platformAdminsRepository.findAppRole(targetUserId),
    ]);

    if (targetCurrentRole === 'admin' && actorPlatformRole !== 'super_admin') {
      throw new ForbiddenException(
        'Only the super-admin can change Admin-level roles.',
      );
    }

    await this.platformAdminsRepository.setAppRoleSource(
      targetUserId,
      'github_team',
    );
    await this.audit(
      actorId,
      'admin.app_role.reset_to_github',
      'Admin reset global role to GitHub team sync',
      { targetUserId, previousRole: targetCurrentRole },
    );
  }

  async listFeedback(
    actorId: string,
    status?: FeedbackStatus,
  ): Promise<FeedbackRecord[]> {
    const items = await this.feedbackService.listAll(status);
    await this.audit(
      actorId,
      'admin.feedback.listed',
      'Admin listed feedback',
      {
        status: status ?? null,
        returned: items.length,
      },
    );
    return items;
  }

  async triageFeedback(
    actorId: string,
    feedbackId: string,
    input: { status?: FeedbackStatus; adminResponse?: string },
  ): Promise<FeedbackRecord> {
    const updated = await this.feedbackService.triage(feedbackId, {
      respondedBy: actorId,
      ...(input.status !== undefined && { status: input.status }),
      ...(input.adminResponse !== undefined && {
        adminResponse: input.adminResponse,
      }),
    });
    await this.audit(
      actorId,
      'admin.feedback.triaged',
      'Admin triaged feedback',
      { feedbackId, status: input.status ?? null },
    );
    return updated;
  }

  async getAccessLog(actorId: string): Promise<AdminAccessLogResponse> {
    const items = await this.activityLog.listEventsByCodePrefix('admin.', 100);
    await this.audit(
      actorId,
      'admin.access_log.viewed',
      'Admin viewed access log',
      {},
    );
    return { items };
  }

  private async countsFor(
    rows: readonly AdminUserRow[],
  ): Promise<Map<string, AdminUserCounts>> {
    const userIds = rows.map((row) => row.id);
    const [projects, failures] = await Promise.all([
      this.projectFootprint.countOwnedProjects(userIds),
      this.pipelineFootprint.countFailedRuns(userIds),
    ]);
    return new Map(
      userIds.map((id) => [
        id,
        {
          projectCount: projects.get(id) ?? 0,
          errorCount: failures.get(id) ?? 0,
        },
      ]),
    );
  }

  getNotificationSwitch(): Promise<NotificationSwitch> {
    return this.notificationSwitch.read();
  }

  async setNotificationSwitch(
    actorId: string,
    enabled: boolean,
  ): Promise<NotificationSwitch> {
    const actor = await this.adminRepository.findUserById(actorId);
    const saved = await this.notificationSwitch.set(enabled, {
      id: actorId,
      login: actor?.login ?? null,
    });
    await this.audit(
      actorId,
      'admin.notifications.switched',
      `Admin turned notifications ${enabled ? 'on' : 'off'} for everyone`,
      { enabled },
    );
    return saved;
  }

  private async audit(
    actorUserId: string,
    eventCode: string,
    message: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.auditEventsService.recordAlwaysOn({
        actorUserId,
        eventCode,
        message,
        metadata,
      });
    } catch (error) {
      this.logger.warn(
        `Admin audit event ${eventCode} was not recorded: ${String(error)}`,
      );
    }
  }
}
