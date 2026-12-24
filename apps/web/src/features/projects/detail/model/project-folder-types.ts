import type { ProjectFolderWire } from '@/shared/api/contracts';

export type {
  FolderRepoRole,
  ProjectFolderRepository,
  ProjectFolderWire,
} from '@/shared/api/contracts';

export type ProjectFolderSummary = ProjectFolderWire;

export interface RepoSwitchOption {
  key: string;
  projectId: string | null;
  roleLabel: string | null;
  label: string;
  current: boolean;
}

export interface RepoSwitchPresentation {
  projectName: string | null;
  options: RepoSwitchOption[];
}

export type ProjectFolderStatus = 'idle' | 'loading' | 'ready' | 'unavailable';
