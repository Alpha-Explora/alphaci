import type {
  AdminUserDetail,
  AdminUsersPage,
  AppRole,
  AppRoleSource,
  FeedbackRecord,
  FeedbackStatus,
  GithubOrganization,
  GithubOrganizationsResponse,
  Instance,
  InstancesResponse,
  NotificationSwitch,
  PlatformAdminRecord,
  SaveInstanceRequest,
  SpecialAccessResponse,
} from '@/shared/api/contracts';
import { request } from '@/shared/api/request';
import type { SpecialAccess } from '@/shared/api/special-access';

export type { AppRole, AppRoleSource };
export type {
  AdminUserActivity,
  AdminUserDetail,
  AdminUserError,
  AdminUserListItem,
  AdminUserProject,
  AdminUsersPage,
  AdminUserWorkflow,
  FeedbackCategory,
  FeedbackRecord,
  FeedbackStatus,
  GithubOrganization,
  GithubOrganizationAccess,
  GithubOrganizationsResponse,
  Instance,
  InstanceOutage,
  InstanceState,
  NotificationSwitch,
} from '@/shared/api/contracts';

export const APP_ROLE_LABELS: Record<AppRole, string> = {
  admin: 'Admin',
  lead: 'Product owner',
  qa: 'QA Team',
  member: 'Developer',
};

export async function getAdminUsers(params?: {
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<AdminUsersPage> {
  const query = new URLSearchParams();
  if (params?.search) query.set('search', params.search);
  if (params?.limit != null) query.set('limit', String(params.limit));
  if (params?.offset != null) query.set('offset', String(params.offset));
  const qs = query.toString();
  return request<AdminUsersPage>(`/admin/users${qs ? `?${qs}` : ''}`);
}

export async function getAdminUser(id: string): Promise<AdminUserDetail> {
  return request<AdminUserDetail>(`/admin/users/${id}`);
}

export async function setUserAppRole(id: string, role: AppRole): Promise<void> {
  await request(`/admin/users/${id}/app-role`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  });
}

export async function resetUserAppRoleToGithub(id: string): Promise<void> {
  await request(`/admin/users/${id}/app-role/reset`, { method: 'POST' });
}

export async function setUserSpecialAccess(
  id: string,
  access: SpecialAccess[],
): Promise<void> {
  await request<SpecialAccessResponse>(`/admin/users/${id}/special-access`, {
    method: 'PATCH',
    body: JSON.stringify({ access }),
  });
}

export function getSuperAdmins(): Promise<PlatformAdminRecord[]> {
  return request<PlatformAdminRecord[]>('/admin/admins');
}

export function getInstances(): Promise<InstancesResponse> {
  return request<InstancesResponse>('/admin/instances');
}

export function addInstance(input: SaveInstanceRequest): Promise<Instance> {
  return request<Instance>('/admin/instances', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateInstance(
  id: string,
  input: SaveInstanceRequest,
): Promise<Instance> {
  return request<Instance>(`/admin/instances/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function checkInstance(id: string): Promise<Instance> {
  return request<Instance>(`/admin/instances/${id}/check`, { method: 'POST' });
}

export async function removeInstance(id: string): Promise<void> {
  await request(`/admin/instances/${id}`, { method: 'DELETE' });
}

export async function grantSuperAdmin(id: string): Promise<void> {
  await request(`/admin/users/${id}/role`, {
    method: 'POST',
    body: JSON.stringify({ role: 'super_admin' }),
  });
}

export async function revokeSuperAdmin(id: string): Promise<void> {
  await request(`/admin/users/${id}/role`, { method: 'DELETE' });
}

export async function getAdminFeedback(
  status?: FeedbackStatus,
): Promise<FeedbackRecord[]> {
  const qs = status ? `?status=${status}` : '';
  return request<FeedbackRecord[]>(`/admin/feedback${qs}`);
}

export async function triageAdminFeedback(
  id: string,
  body: { status?: FeedbackStatus; adminResponse?: string },
): Promise<FeedbackRecord> {
  return request<FeedbackRecord>(`/admin/feedback/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function getNotificationSwitch(): Promise<NotificationSwitch> {
  return request<NotificationSwitch>('/admin/notification-switch');
}

export function getGithubOrganizations(): Promise<GithubOrganizationsResponse> {
  return request<GithubOrganizationsResponse>('/admin/github-organizations');
}

export function addGithubOrganization(
  login: string,
): Promise<GithubOrganization> {
  return request<GithubOrganization>('/admin/github-organizations', {
    method: 'POST',
    body: JSON.stringify({ login }),
  });
}

export function checkGithubOrganization(
  id: string,
): Promise<GithubOrganization> {
  return request<GithubOrganization>(
    `/admin/github-organizations/${id}/check`,
    { method: 'POST' },
  );
}

export async function removeGithubOrganization(id: string): Promise<void> {
  await request(`/admin/github-organizations/${id}`, { method: 'DELETE' });
}

export function setNotificationSwitch(
  enabled: boolean,
): Promise<NotificationSwitch> {
  return request<NotificationSwitch>('/admin/notification-switch', {
    method: 'PUT',
    body: JSON.stringify({ enabled }),
  });
}
