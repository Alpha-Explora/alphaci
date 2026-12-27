import type { RepositoryNameHolder } from './repository-name.port';

export interface LinkedRepository {
  repositoryId: string;
  projectId: string | null;
  groupId: string;
  createdBy: string | null;
  name: string;
  repoFullName: string;
  githubRepoId: string | null;
  archived: boolean;
}

export interface LinkedRepositoriesPort extends RepositoryNameHolder {
  listAll(): Promise<LinkedRepository[]>;
  findById(repositoryId: string): Promise<LinkedRepository | null>;
  findByProject(projectId: string): Promise<LinkedRepository | null>;
  findByFullName(repoFullName: string): Promise<LinkedRepository | null>;
  saveGithubId(repositoryId: string, githubRepoId: string): Promise<void>;
  setArchived(repositoryId: string, archived: boolean): Promise<void>;
}

export const LINKED_REPOSITORIES = Symbol('LinkedRepositoriesPort');
