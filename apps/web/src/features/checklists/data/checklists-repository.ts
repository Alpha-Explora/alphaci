import { request } from '@/shared/api/request';

import type {
  QaChecklist,
  QaChecklistListResponse,
} from '../model/checklist-types';

function id(value: string): string {
  return encodeURIComponent(value);
}

export const checklistsRepository = {
  listForWorkspace(
    workspaceId: string,
    options: { includeArchived?: boolean } = {},
  ): Promise<QaChecklistListResponse> {
    const includeArchived = options.includeArchived === true ? 'true' : 'false';
    return request<QaChecklistListResponse>(
      `/workspaces/${id(workspaceId)}/qa-checklists?includeArchived=${includeArchived}`,
    );
  },

  listForProject(projectId: string): Promise<QaChecklistListResponse> {
    return request<QaChecklistListResponse>(
      `/projects/${id(projectId)}/qa-checklists`,
    );
  },

  get(checklistId: string): Promise<QaChecklist> {
    return request<QaChecklist>(`/qa-checklists/${id(checklistId)}`);
  },
};
