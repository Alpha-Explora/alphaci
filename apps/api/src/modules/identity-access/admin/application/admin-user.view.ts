import type { UserActivityRow } from '#kernel/ports/audit.port';
import type {
  UserFailedRunRow,
  UserProjectRow,
  UserSubscriptionSummary,
  UserWorkflowRow,
} from '#kernel/ports/user-footprint.port';
import type { AdminUserRow } from '../infrastructure/admin.repository';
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
  projects: UserProjectRow[];
  workflows: UserWorkflowRow[];
  recentErrors: UserFailedRunRow[];
  recentActivity: UserActivityRow[];
}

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
