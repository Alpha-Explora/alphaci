import { requirementsRepository } from '@/features/checklists/data';
import { archiveDeliveryProject } from '@/features/groups/data';
import { request } from '@/shared/api/request';

import type {
  CreateProjectFolderRequest,
  DeleteProjectFolderRequest,
  DeleteProjectOutcome,
  MoveOutcome,
  MoveRepositoryRequest,
  ProjectFoldersSnapshot,
} from '../model/project-folder-types';

const enc = encodeURIComponent;

export const projectFoldersRepository = {
  async list(groupId: string): Promise<ProjectFoldersSnapshot> {
    return request<ProjectFoldersSnapshot>(
      `/groups/${enc(groupId)}/project-folders`,
    );
  },

  async create(
    groupId: string,
    input: CreateProjectFolderRequest,
  ): Promise<void> {
    await request<unknown>(`/groups/${enc(groupId)}/projects`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async moveRepository(
    repositoryId: string,
    deliveryProjectId: string,
    confirmAccessChange = false,
  ): Promise<MoveOutcome> {
    const body: MoveRepositoryRequest = {
      deliveryProjectId,
      ...(confirmAccessChange && { confirmAccessChange: true }),
    };
    return request<MoveOutcome>(`/repositories/${enc(repositoryId)}/move`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async archive(deliveryProjectId: string): Promise<void> {
    await archiveDeliveryProject(deliveryProjectId);
  },

  async deleteProject(
    deliveryProjectId: string,
    input: DeleteProjectFolderRequest,
  ): Promise<DeleteProjectOutcome> {
    return request<DeleteProjectOutcome>(
      `/delivery-projects/${enc(deliveryProjectId)}`,
      {
        method: 'DELETE',
        body: JSON.stringify(input),
      },
    );
  },

  requirementCounts(groupId: string): Promise<Record<string, number>> {
    return requirementsRepository.countsByProject(groupId);
  },
};
