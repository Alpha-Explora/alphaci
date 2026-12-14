export {
  ProjectExplorer,
  ProjectExplorerHost,
  type ProjectExplorerActions,
  type ProjectExplorerSlot,
} from './views/project-explorer';
export {
  useProjectFoldersViewModel,
  type ProjectFoldersViewModel,
} from './view-models/use-project-folders-view-model';

export type {
  FolderRepository,
  ProjectFolder,
  ProjectFoldersSnapshot,
  RepoRole,
} from './model/project-folder-types';
export {
  createRepositoryHref,
  folderLandingProjectId,
} from './model/project-folder-rules';
