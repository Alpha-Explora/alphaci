import type {
  AdminUserActivityRow,
  AdminUserErrorRow,
  AdminUserListRow,
  AdminUserProjectRow,
  AdminUserSubscriptionRow,
  AdminUserWorkflowRow,
} from '../infrastructure/admin.repository';
import type {
  AppRole,
  AppRoleSource,
} from '../infrastructure/platform-admins.repository';
import {
  parseSpecialAccess,
  type SpecialAccess,
} from '#kernel/rules/special-access.rules';

export interface AdminUserListItem {
  id: string;
  login: string;
  displayName: string | null;
  email: string | null;
  avatarUrl: string | null;
  provider: string;
  createdAt: string;
  lastLoginAt: string | null;
  archivedAt: string | null;
  onboardingCompleted: boolean;
  appRole: AppRole;
  appRoleSource: AppRoleSource;
  specialAccess: SpecialAccess[];
  projectCount: number;
  errorCount: number;
}

export interface AdminUserDetail extends AdminUserListItem {
  subscription: {
    plan: string;
    planCode: string;
    status: string;
    currentPeriodEnd: string | null;
  } | null;
  projects: AdminUserProjectRow[];
  workflows: AdminUserWorkflowRow[];
  recentErrors: AdminUserErrorRow[];
  recentActivity: AdminUserActivityRow[];
}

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
