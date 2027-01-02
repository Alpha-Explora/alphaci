import {
  addGithubOrganization,
  checkGithubOrganization,
  getAdminFeedback,
  getAdminUser,
  getAdminUsers,
  getGithubOrganizations,
  getNotificationSwitch,
  getSuperAdmins,
  grantSuperAdmin,
  removeGithubOrganization,
  resetUserAppRoleToGithub,
  revokeSuperAdmin,
  setNotificationSwitch,
  setUserAppRole,
  setUserSpecialAccess,
  triageAdminFeedback,
} from '@/features/admin/data/admin-api';
import type { SpecialAccess } from '@/shared/api/special-access';

import type {
  AdminUserDetail,
  AdminUsersPage,
  AppRole,
  FeedbackRecord,
  FeedbackStatus,
  GithubOrganization,
  GithubOrganizationsResponse,
  NotificationSwitch,
} from '../model/admin-types';

const USERS_LIMIT = 50;

export const adminRepository = {
  users(search: string): Promise<AdminUsersPage> {
    return getAdminUsers({ search: search || undefined, limit: USERS_LIMIT });
  },

  user(id: string): Promise<AdminUserDetail> {
    return getAdminUser(id);
  },

  setUserRole(id: string, role: AppRole): Promise<void> {
    return setUserAppRole(id, role);
  },

  resetUserRoleToGithub(id: string): Promise<void> {
    return resetUserAppRoleToGithub(id);
  },

  setUserSpecialAccess(id: string, access: SpecialAccess[]): Promise<void> {
    return setUserSpecialAccess(id, access);
  },

  async superAdminIds(): Promise<string[]> {
    return (await getSuperAdmins()).map(({ userId }) => userId);
  },

  setSuperAdmin(id: string, on: boolean): Promise<void> {
    return on ? grantSuperAdmin(id) : revokeSuperAdmin(id);
  },

  feedback(status: FeedbackStatus | 'all'): Promise<FeedbackRecord[]> {
    return getAdminFeedback(status === 'all' ? undefined : status);
  },

  triageFeedback(id: string, status: FeedbackStatus): Promise<FeedbackRecord> {
    return triageAdminFeedback(id, { status });
  },

  notificationSwitch(): Promise<NotificationSwitch> {
    return getNotificationSwitch();
  },

  setNotifications(enabled: boolean): Promise<NotificationSwitch> {
    return setNotificationSwitch(enabled);
  },

  githubOrganizations(): Promise<GithubOrganizationsResponse> {
    return getGithubOrganizations();
  },

  addGithubOrganization(login: string): Promise<GithubOrganization> {
    return addGithubOrganization(login);
  },

  checkGithubOrganization(id: string): Promise<GithubOrganization> {
    return checkGithubOrganization(id);
  },

  removeGithubOrganization(id: string): Promise<void> {
    return removeGithubOrganization(id);
  },
};
