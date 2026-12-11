export type FolderRepoRole = 'frontend' | 'backend' | 'service' | 'app';

export interface ProjectFolderWire {
  deliveryProjectId: string | null;
  groupId: string | null;
  name: string;
  repositories: Array<{
    projectId: string | null;
    name: string;
    repoFullName: string | null;
    role: FolderRepoRole | null;
    status: string | null;
  }>;
}

export interface ProjectFolderRepository {
  projectId: string | null;
  name: string;
  repoFullName: string | null;
  role: FolderRepoRole | null;
  status: string | null;
}

export interface ProjectFolderSummary {
  deliveryProjectId: string | null;
  groupId: string | null;
  name: string;
  canAccessQa?: boolean;
  repositories: ProjectFolderRepository[];
}

export interface RepoSwitchOption {
  key: string;
  projectId: string | null;
  role: FolderRepoRole | null;
  roleLabel: string;
  label: string;
  pairName?: string | null;
  startsPair?: boolean;
  repoFullName: string | null;
  current: boolean;
  disabled: boolean;
}

export interface RepoSwitchOptionDisplay {
  pairHeading: string | null;
  ariaLabel: string | undefined;
  paired: true | undefined;
  showName: boolean;
  pending: true | undefined;
  tooltip: string | undefined;
  title: string | undefined;
}

export interface RepoSwitchPresentation {
  projectName: string | null;
  options: RepoSwitchOption[];
}

export type ProjectFolderStatus = 'idle' | 'loading' | 'ready' | 'unavailable';
