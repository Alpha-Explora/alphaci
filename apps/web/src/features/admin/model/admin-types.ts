export type {
  AdminUserDetail,
  AdminUsersPage,
  AppRole,
  FeedbackRecord,
  FeedbackStatus,
  GithubOrganization,
  GithubOrganizationAccess,
  GithubOrganizationsResponse,
  Instance,
  InstanceOutage,
  InstanceState,
  NotificationSwitch,
} from '@/features/admin/data/admin-api';
export { APP_ROLE_LABELS } from '@/features/admin/data/admin-api';

export type AdminStatus = 'loading' | 'ready' | 'error';
