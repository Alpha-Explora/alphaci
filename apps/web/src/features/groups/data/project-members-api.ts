import type {
  ProjectMemberChangeResponse,
  ProjectMembersResponse,
  ProjectMembersSyncResponse,
} from '@/features/groups/data/hierarchy-contracts';
import { request } from '@/shared/api/request';

const enc = encodeURIComponent;

function membersPath(deliveryProjectId: string): string {
  return `/delivery-projects/${enc(deliveryProjectId)}/members`;
}

export function getProjectMembers(
  deliveryProjectId: string,
): Promise<ProjectMembersResponse> {
  return request<ProjectMembersResponse>(membersPath(deliveryProjectId));
}

export function addProjectMember(
  deliveryProjectId: string,
  userId: string,
): Promise<ProjectMemberChangeResponse> {
  return request<ProjectMemberChangeResponse>(membersPath(deliveryProjectId), {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
}

export function removeProjectMember(
  deliveryProjectId: string,
  memberUserId: string,
): Promise<ProjectMemberChangeResponse> {
  return request<ProjectMemberChangeResponse>(
    `${membersPath(deliveryProjectId)}/${enc(memberUserId)}`,
    { method: 'DELETE' },
  );
}

export function setProjectDevLead(
  deliveryProjectId: string,
  userId: string | null,
): Promise<ProjectMembersResponse> {
  return request<ProjectMembersResponse>(
    `/delivery-projects/${enc(deliveryProjectId)}/dev-lead`,
    { method: 'PUT', body: JSON.stringify({ userId }) },
  );
}

export function syncProjectMembers(
  deliveryProjectId: string,
): Promise<ProjectMembersSyncResponse> {
  return request<ProjectMembersSyncResponse>(
    `${membersPath(deliveryProjectId)}/sync`,
    { method: 'POST' },
  );
}
