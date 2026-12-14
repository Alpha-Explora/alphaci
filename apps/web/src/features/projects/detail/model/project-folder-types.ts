import type { FolderRepoRole, ProjectFolderWire } from '@/shared/api/contracts';

export type {
  FolderRepoRole,
  ProjectFolderRepository,
  ProjectFolderWire,
} from '@/shared/api/contracts';

export type ProjectFolderSummary = ProjectFolderWire;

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
