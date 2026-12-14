import type {
  WorkspaceMemberSummary,
  WorkspacesMeResponse,
} from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

export async function getMyWorkspaces(): Promise<WorkspacesMeResponse> {
  return request<WorkspacesMeResponse>('/workspaces/me');
}

export async function getWorkspaceMembers(
  workspaceId: string,
): Promise<WorkspaceMemberSummary[]> {
  return request<WorkspaceMemberSummary[]>(
    `/workspaces/${encodeURIComponent(workspaceId)}/members`,
  );
}
