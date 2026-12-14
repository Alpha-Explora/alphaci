import type {
  AdminAccessLogResponse,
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
  type AuditSecurityPort,
} from '#kernel/ports/audit.port';
import {
  FEEDBACK_PORT,
  type FeedbackPort,
  type FeedbackRecord,
  type FeedbackStatus,
} from '#kernel/ports/feedback.port';
import {
  parseSpecialAccess,
  type SpecialAccess,
} from '#kernel/rules/special-access.rules';
import {
  AdminRepository,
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
  type AdminUserDetail,
} from './admin-user.view';

const DEFAULT_PAGE_SIZE = 25;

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

    return {
      items: rows.map(toAdminUserListItem),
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

    const [subscription, projects, workflows, recentErrors, recentActivity] =
      await Promise.all([
        this.adminRepository.findUserSubscription(targetUserId),
        this.adminRepository.listUserProjects(targetUserId),
        this.adminRepository.listUserWorkflows(targetUserId),
        this.adminRepository.listUserErrors(targetUserId, 25),
        this.adminRepository.listUserActivity(targetUserId, 25),
      ]);

    await this.audit(actorId, 'admin.user.viewed', 'Admin viewed user detail', {
      targetUserId,
    });

    return toAdminUserDetail(row, {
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
    const errors = await this.adminRepository.listUserErrors(targetUserId, 100);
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
    const items = await this.adminRepository.listAdminAccessLog(100);
    await this.audit(
      actorId,
      'admin.access_log.viewed',
      'Admin viewed access log',
      {},
    );
    return { items };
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
