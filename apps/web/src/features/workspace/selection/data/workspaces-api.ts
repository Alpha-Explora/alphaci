import type { WorkspacesMeResponse } from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

export async function getMyWorkspaces(): Promise<WorkspacesMeResponse> {
  return request<WorkspacesMeResponse>('/workspaces/me');
}
