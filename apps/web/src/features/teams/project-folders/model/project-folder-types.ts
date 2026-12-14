import type {
  DeletedProjectRepository,
  DeliveryProjectDeleteResponse,
  FolderRepoRole,
  RepositoryMoveOutcome,
  TeamFolderProject,
  TeamFolderRepository,
  TeamProjectFolder,
  TeamProjectFoldersResponse,
  TeamUnfiledProject,
} from '@/shared/api/contracts';

export type RepoRole = FolderRepoRole;
export type FolderProject = TeamFolderProject;
export type FolderRepository = TeamFolderRepository;
export type ProjectFolder = TeamProjectFolder;
export type UnfiledProject = TeamUnfiledProject;
export type ProjectFoldersSnapshot = TeamProjectFoldersResponse;
export type MoveOutcome = RepositoryMoveOutcome;
export type DeletedRepository = DeletedProjectRepository;
export type DeleteProjectOutcome = DeliveryProjectDeleteResponse;

export interface CreateProjectFolderRequest {
  name: string;
  description?: string;
}

export interface MoveRepositoryRequest {
  deliveryProjectId: string;
  confirmAccessChange?: boolean;
}

export interface DeleteProjectFolderRequest {
  confirmName: string;
  deleteGithubRepos?: boolean;
  deleteProviderResources?: boolean;
  deleteSonarProjects?: boolean;
}

export interface MoveAccessLoss {
  message: string;
  people: string[];
}

export interface DeleteProjectFailure {
  code: string;
  message: string;
  deletedRepositories: DeletedRepository[];
  failedRepository: { repositoryId: string; name: string } | null;
}

export type ProjectFoldersStatus = 'loading' | 'ready' | 'error';
