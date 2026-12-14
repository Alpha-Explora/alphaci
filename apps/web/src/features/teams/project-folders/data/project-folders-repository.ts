import { requirementsRepository } from '@/features/checklists/data';
import { archiveDeliveryProject } from '@/features/groups/data';
import { request } from '@/shared/api/request';

import {
  normaliseDeleteOutcome,
  normaliseMoveOutcome,
  normaliseProjectFolders,
} from '../model/project-folder-rules';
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
    const raw = await request<unknown>(
      `/groups/${enc(groupId)}/project-folders`,
    );
    return normaliseProjectFolders(raw, groupId);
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
    const raw = await request<unknown>(
      `/repositories/${enc(repositoryId)}/move`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
    return normaliseMoveOutcome(raw);
  },

  async archive(deliveryProjectId: string): Promise<void> {
    await archiveDeliveryProject(deliveryProjectId);
  },

  async deleteProject(
    deliveryProjectId: string,
    input: DeleteProjectFolderRequest,
  ): Promise<DeleteProjectOutcome> {
    const raw = await request<unknown>(
      `/delivery-projects/${enc(deliveryProjectId)}`,
      {
        method: 'DELETE',
        body: JSON.stringify(input),
      },
    );
    return normaliseDeleteOutcome(raw, deliveryProjectId);
  },

  requirementCounts(groupId: string): Promise<Record<string, number>> {
    return requirementsRepository.countsByProject(groupId);
  },
};
