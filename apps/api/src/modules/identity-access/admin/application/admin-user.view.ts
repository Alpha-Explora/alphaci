import type {
  AdminUserDetail,
  AdminUserListItem,
} from '@alphaci/api-contracts';
import type { UserActivityRow } from '#kernel/ports/audit.port';
import type {
  UserFailedRunRow,
  UserProjectRow,
  UserSubscriptionSummary,
  UserWorkflowRow,
} from '#kernel/ports/user-footprint.port';
import type { AdminUserRow } from '../infrastructure/admin.repository';
import { parseSpecialAccess } from '#kernel/rules/special-access.rules';

export interface AdminUserCounts {
  projectCount: number;
  errorCount: number;
}

export function toAdminUserListItem(
  row: AdminUserRow,
  counts: AdminUserCounts,
): AdminUserListItem {
  return redactSensitiveFields({
    id: row.id,
    login: row.login,
    displayName: row.display_name,
    email: row.email,
    avatarUrl: row.avatar_url,
    provider: row.provider,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
    archivedAt: row.archived_at,
    onboardingCompleted: row.onboarding_completed_at != null,
    appRole: row.app_role,
    appRoleSource: row.app_role_source,
    specialAccess: parseSpecialAccess(row.special_access ?? []),
    projectCount: counts.projectCount,
    errorCount: counts.errorCount,
  });
}

export function toAdminUserDetail(
  row: AdminUserRow,
  counts: AdminUserCounts,
  parts: {
    subscription: UserSubscriptionSummary | null;
    projects: UserProjectRow[];
    workflows: UserWorkflowRow[];
    recentErrors: UserFailedRunRow[];
    recentActivity: UserActivityRow[];
  },
): AdminUserDetail {
  return {
    ...toAdminUserListItem(row, counts),
    subscription: parts.subscription
      ? {
          plan: parts.subscription.plan,
          planCode: parts.subscription.planCode,
          status: parts.subscription.status,
          currentPeriodEnd: parts.subscription.currentPeriodEnd,
        }
      : null,
    projects: parts.projects,
    workflows: parts.workflows,
    recentErrors: parts.recentErrors,
    recentActivity: parts.recentActivity,
  };
}

export function redactSensitiveFields(
  item: AdminUserListItem,
): AdminUserListItem {
  return {
    ...item,
    email: item.email,
  };
}
