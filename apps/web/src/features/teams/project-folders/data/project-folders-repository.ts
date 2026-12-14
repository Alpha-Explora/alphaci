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

/* The only place in the project explorer that performs I/O. View-models call
 * this; views never do. Every read is normalised here, so nothing above this
 * file ever sees a raw wire object. */

const enc = encodeURIComponent;

export const projectFoldersRepository = {
  async list(groupId: string): Promise<ProjectFoldersSnapshot> {
    const raw = await request<unknown>(
      `/groups/${enc(groupId)}/project-folders`,
    );
    return normaliseProjectFolders(raw, groupId);
  },

  /** Creates an empty Project in the team. Lead/admin only. */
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

  /** Hide an emptied Project (reuses the existing delivery-project archive). */
  async archive(deliveryProjectId: string): Promise<void> {
    await archiveDeliveryProject(deliveryProjectId);
  },

  /** Deletes a Project and every repository inside it. Irreversible. Lead/admin only. */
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

  /** How many live requirements each of the team's Projects has, for the Project cards. */
  requirementCounts(groupId: string): Promise<Record<string, number>> {
    return requirementsRepository.countsByProject(groupId);
  },
};
