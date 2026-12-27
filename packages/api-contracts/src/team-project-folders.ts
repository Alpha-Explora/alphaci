import type { ProjectFolderRepositoryRole } from './project-folder.js';

export type TeamRepositoryStatus = 'pending' | 'active' | 'archived';

export interface TeamFolderProject {
  id: string;
  role: ProjectFolderRepositoryRole;
  status: string;
  repoShape: string | null;
}

export interface TeamFolderRepository {
  repositoryId: string;
  name: string;
  repoFullName: string | null;
  status: TeamRepositoryStatus;
  project: TeamFolderProject | null;
}

export interface TeamProjectFolder {
  deliveryProjectId: string;
  systemId: string;
  name: string;
  createdAt: string;
  featureCount: number;
  repositories: TeamFolderRepository[];
  archivedRepositories: TeamFolderRepository[];
}

export interface TeamArchivedProject {
  deliveryProjectId: string;
  name: string;
}

export interface TeamUnfiledProject {
  id: string;
  name: string;
  repoFullName: string | null;
  role: ProjectFolderRepositoryRole;
  status: string;
  repoShape: string | null;
}

export interface TeamProjectFoldersResponse {
  groupId: string;
  canManage: boolean;
  canCreateProject: boolean;
  canCreateRepository: boolean;
  folders: TeamProjectFolder[];
  archivedProjects: TeamArchivedProject[];
  unfiled: TeamUnfiledProject[];
}

export interface RepositoryMoveOutcome {
  moved: boolean;
  sourceDeliveryProjectId: string;
  sourceDeliveryProjectEmpty: boolean;
}

export interface DeletedProjectRepository {
  repositoryId: string;
  name: string;
  projectId: string | null;
  githubRepoDeleted: boolean;
}

export interface DeliveryProjectDeleteResponse {
  deliveryProjectId: string;
  name: string;
  deletedRepositories: DeletedProjectRepository[];
}
