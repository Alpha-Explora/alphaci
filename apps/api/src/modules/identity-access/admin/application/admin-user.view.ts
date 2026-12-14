import type {
  AdminUserDetail,
  AdminUserListItem,
} from '@alphaci/api-contracts';
import type {
  AdminUserActivityRow,
  AdminUserErrorRow,
  AdminUserListRow,
  AdminUserProjectRow,
  AdminUserSubscriptionRow,
  AdminUserWorkflowRow,
} from '../infrastructure/admin.repository';
import { parseSpecialAccess } from '#kernel/rules/special-access.rules';

export function toAdminUserListItem(row: AdminUserListRow): AdminUserListItem {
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
    projectCount: row.project_count,
    errorCount: row.error_count,
  });
}

export function toAdminUserDetail(
  row: AdminUserListRow,
  parts: {
    subscription: AdminUserSubscriptionRow | null;
    projects: AdminUserProjectRow[];
    workflows: AdminUserWorkflowRow[];
    recentErrors: AdminUserErrorRow[];
    recentActivity: AdminUserActivityRow[];
  },
): AdminUserDetail {
  return {
    ...toAdminUserListItem(row),
    subscription: parts.subscription
      ? {
          plan: parts.subscription.plan,
          planCode: parts.subscription.plan_code,
          status: parts.subscription.status,
          currentPeriodEnd: parts.subscription.current_period_end,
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

export type { AdminUserDetail, AdminUserListItem };
