import { ApiError } from '../../../../../src/shared/api/request';
import {
  canCreateProjectFolder,
  canCreateRepositoryInProject,
} from '../../../../../src/features/groups/model/creation-role-rules';
import type { AppRole } from '../../../../../src/shared/api/contracts';
import type { ProjectFoldersSnapshot } from '../../../../../src/features/teams/project-folders/model/project-folder-types';

export const GROUP_ID = 'ws-1';

export function foldersWire(
  overrides: Partial<ProjectFoldersSnapshot> = {},
  role: AppRole | null | undefined = 'lead',
): ProjectFoldersSnapshot {
  return {
    groupId: GROUP_ID,
    canManage: true,
    canCreateProject: canCreateProjectFolder(role),
    canCreateRepository: canCreateRepositoryInProject(role),
    folders: [
      {
        deliveryProjectId: 'dp-1',
        systemId: 'sys-1',
        name: 'testfinals',
        createdAt: '2026-09-20T00:00:00.000Z',
        featureCount: 1,
        archivedRepositories: [],
        repositories: [
          {
            repositoryId: 'repo-fe',
            name: 'testfinals-frontend',
            repoFullName: 'Org/testfinals-fe',
            status: 'active',
            project: {
              id: 'proj-fe',
              role: 'frontend',
              status: 'provisioned',
              repoShape: 'multi',
            },
          },
          {
            repositoryId: 'repo-be',
            name: 'testfinals-backend',
            repoFullName: 'Org/testfinals-be',
            status: 'active',
            project: {
              id: 'proj-be',
              role: 'backend',
              status: 'provisioned',
              repoShape: 'multi',
            },
          },
        ],
      },
      {
        deliveryProjectId: 'dp-2',
        systemId: 'sys-1',
        name: 'wallet',
        createdAt: '2026-09-21T00:00:00.000Z',
        featureCount: 1,
        archivedRepositories: [],
        repositories: [],
      },
    ],
    archivedProjects: [],
    unfiled: [
      {
        id: 'proj-blaine',
        name: 'blaine',
        repoFullName: 'Org/blaine',
        role: 'app',
        status: 'provisioned',
        repoShape: 'standalone',
      },
    ],
    ...overrides,
  };
}

export function foldersSnapshot(
  overrides: Partial<ProjectFoldersSnapshot> = {},
  role: AppRole | null | undefined = 'lead',
): ProjectFoldersSnapshot {
  return foldersWire(overrides, role);
}

export function apiError(status: number, details?: unknown): ApiError {
  return new ApiError(`HTTP ${status}`, status, details);
}
