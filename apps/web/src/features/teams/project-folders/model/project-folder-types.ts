export type RepoRole = 'frontend' | 'backend' | 'service' | 'app';

export interface FolderProjectWire {
  id: string;
  role: RepoRole;
  status: string;
  repoShape: string | null;
}

export interface FolderRepositoryWire {
  repositoryId: string;
  name: string;
  repoFullName: string | null;
  status: string;
  project: FolderProjectWire | null;
}

export interface ProjectFolderWire {
  deliveryProjectId: string;
  systemId: string;
  name: string;
  createdAt: string;
  featureCount?: number;
  repositories: FolderRepositoryWire[];
}

export interface UnfiledProjectWire {
  id: string;
  name: string;
  repoFullName: string | null;
  role: RepoRole;
  status: string;
  repoShape: string | null;
}

export interface ProjectFoldersResponseWire {
  groupId: string;
  canManage: boolean;
  canCreateProject?: boolean;
  canCreateRepository?: boolean;
  folders: ProjectFolderWire[];
  unfiled: UnfiledProjectWire[];
}

export interface CreateProjectFolderRequest {
  name: string;
  description?: string;
}

export interface MoveRepositoryRequest {
  deliveryProjectId: string;
  confirmAccessChange?: boolean;
}

export interface MoveRepositoryResponseWire {
  repository: Record<string, unknown>;
  moved: boolean;
  sourceDeliveryProjectId: string | null;
  sourceDeliveryProjectEmpty: boolean;
}

export interface DeleteProjectFolderRequest {
  confirmName: string;
  deleteGithubRepos?: boolean;
  deleteProviderResources?: boolean;
  deleteSonarProjects?: boolean;
}

export interface DeletedRepositoryWire {
  repositoryId: string;
  name: string;
  projectId: string | null;
  githubRepoDeleted: boolean;
}

export interface DeleteProjectFolderResponseWire {
  deliveryProjectId: string;
  name: string;
  deletedRepositories: DeletedRepositoryWire[];
}

export interface DeleteProjectFolderConflictWire {
  code: string;
  message: string;
  deletedRepositories: DeletedRepositoryWire[];
  failedRepository: { repositoryId: string; name: string };
}

export interface FolderProject {
  id: string;
  role: RepoRole;
  status: string;
  repoShape: string | null;
}

export interface FolderRepository {
  repositoryId: string;
  name: string;
  repoFullName: string | null;
  status: string;
  project: FolderProject | null;
}

export interface ProjectFolder {
  deliveryProjectId: string;
  systemId: string;
  name: string;
  createdAt: string | null;
  featureCount: number | null;
  repositories: FolderRepository[];
}

export interface UnfiledProject {
  id: string;
  name: string;
  repoFullName: string | null;
  role: RepoRole;
  status: string;
  repoShape: string | null;
}

export interface ProjectFoldersSnapshot {
  groupId: string;
  canManage: boolean;
  canCreateProject: boolean | null;
  canCreateRepository: boolean | null;
  folders: ProjectFolder[];
  unfiled: UnfiledProject[];
}

export interface MoveAccessLoss {
  message: string;
  people: string[];
}

export interface MoveOutcome {
  moved: boolean;
  sourceDeliveryProjectId: string | null;
  sourceDeliveryProjectEmpty: boolean;
}

export interface DeletedRepository {
  repositoryId: string;
  name: string;
  projectId: string | null;
  githubRepoDeleted: boolean;
}

export interface DeleteProjectOutcome {
  deliveryProjectId: string;
  name: string;
  deletedRepositories: DeletedRepository[];
}

export interface DeleteProjectFailure {
  code: string;
  message: string;
  deletedRepositories: DeletedRepository[];
  failedRepository: { repositoryId: string; name: string } | null;
}

export type ProjectFoldersStatus = 'loading' | 'ready' | 'error';
