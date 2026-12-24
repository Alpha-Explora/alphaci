export {
  ProjectExplorer,
  ProjectExplorerHost,
  type ProjectExplorerSlot,
} from './views/project-explorer';
export { ProjectsLayoutSwitch } from './views/projects-layout-switch';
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
