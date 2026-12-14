export type ProjectFolderRepositoryRole =
  'frontend' | 'backend' | 'service' | 'app';

export interface ProjectFolderRepositoryView {
  projectId: string | null;
  name: string;
  repoFullName: string | null;
  role: ProjectFolderRepositoryRole | null;
  status: string | null;
}

export interface ProjectFolderView {
  deliveryProjectId: string | null;
  groupId: string | null;
  name: string;
  repositories: ProjectFolderRepositoryView[];
  canAccessQa?: boolean;
}
