export interface RepositorySyncPort {
  refreshAll(): Promise<void>;
  refreshProject(projectId: string): Promise<void>;
  confirmName(projectId: string, reportedName: string): Promise<boolean>;
}

export const REPOSITORY_SYNC = Symbol('RepositorySyncPort');
