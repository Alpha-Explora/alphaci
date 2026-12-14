import type {
  AdminAccessLogResponse,
  AdminUserDetail,
  AdminUserErrorsResponse,
  AdminUsersPage,
  AppRole,
  AppRoleSource,
  FeedbackRecord,
  FeedbackStatus,
  PlatformAdminRecord,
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
  PlatformAdminRecord,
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

export async function getAdminUserErrors(
  id: string,
): Promise<AdminUserErrorsResponse> {
  return request<AdminUserErrorsResponse>(`/admin/users/${id}/errors`);
}

export async function getPlatformAdmins(): Promise<PlatformAdminRecord[]> {
  return request<PlatformAdminRecord[]>(`/admin/admins`);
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

export async function getAdminAccessLog(): Promise<AdminAccessLogResponse> {
  return request<AdminAccessLogResponse>(`/admin/access-log`);
}
