import type { LinkedRepository } from './linked-repositories.port';

export interface RepositorySyncPort {
  refreshAll(): Promise<void>;
  refreshProject(projectId: string): Promise<LinkedRepository | null>;
  renameRepository(
    repositoryId: string,
    name: string,
    actorUserId: string,
  ): Promise<void>;
  setArchived(
    repositoryId: string,
    archived: boolean,
    actorUserId: string,
  ): Promise<void>;
  confirmName(projectId: string, reportedName: string): Promise<boolean>;
}

export const REPOSITORY_SYNC = Symbol('RepositorySyncPort');
