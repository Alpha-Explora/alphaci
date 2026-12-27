'use client';

import './project-folders.css';

import type { ReactNode } from 'react';

import {
  RenameArchiveDialogs,
  RenameArchiveNotice,
  useRenameArchiveViewModel,
} from '@/features/groups/rename-archive';

import { moveTargets } from '../model/project-folder-rules';
import {
  useCreateProjectFolderViewModel,
  type CreateProjectFolderViewModel,
} from '../view-models/use-create-project-folder-view-model';
import {
  useDeleteProjectViewModel,
  type DeleteProjectViewModel,
} from '../view-models/use-delete-project-view-model';
import {
  useMoveRepositoryViewModel,
  type MoveRepositoryViewModel,
} from '../view-models/use-move-repository-view-model';
import {
  useProjectFoldersViewModel,
  type ProjectFoldersViewModel,
} from '../view-models/use-project-folders-view-model';
import {
  DeleteProjectDialog,
  MoveRepositoryDialog,
  NewProjectDialog,
} from './project-folder-dialogs';
import { ProjectFolderDetail } from './project-folder-detail';
import { CloseIcon } from './project-folder-icons';
import { ProjectFolderList } from './project-folder-list';

function DeleteNoticeBanner({
  del,
}: Readonly<{ del: DeleteProjectViewModel }>) {
  if (!del.notice) return null;
  return (
    <div className="pf-notice" role="status">
      <p className="pf-notice__text">{del.notice}</p>
      <button
        type="button"
        className="pf-notice__close"
        aria-label="Dismiss"
        onClick={del.dismissNotice}
      >
        <CloseIcon />
      </button>
    </div>
  );
}

function MoveNoticeBanner({
  move,
  canManage,
}: Readonly<{ move: MoveRepositoryViewModel; canManage: boolean }>) {
  const notice = move.notice;
  if (!notice) return null;
  return (
    <div className="pf-notice" role="status">
      <p className="pf-notice__text">
        {notice.text}
        {notice.emptied
          ? ` ${notice.emptied.name} has no repositories now.`
          : ''}
      </p>
      {notice.emptied && canManage ? (
        <button
          type="button"
          className="ghost-button"
          disabled={move.status === 'archiving'}
          onClick={() => void move.archiveEmptied()}
        >
          {move.status === 'archiving'
            ? 'Archiving…'
            : `Archive ${notice.emptied.name}`}
        </button>
      ) : null}
      <button
        type="button"
        className="pf-notice__close"
        aria-label="Dismiss"
        onClick={move.dismissNotice}
      >
        <CloseIcon />
      </button>
    </div>
  );
}

export function ProjectExplorer({
  vm,
  create,
}: Readonly<{
  vm: ProjectFoldersViewModel;
  create: CreateProjectFolderViewModel;
}>) {
  const move = useMoveRepositoryViewModel({ onChanged: vm.reload });
  const del = useDeleteProjectViewModel({
    onDeleted: vm.closeFolder,
    onChanged: vm.reload,
  });
  const lifecycle = useRenameArchiveViewModel({
    onChanged: (action, target) => {
      if (action === 'archive' && target.kind === 'project') vm.closeFolder();
      vm.reload();
    },
  });
  const folder = vm.selected;

  return (
    <div className="pf-section">
      <MoveNoticeBanner move={move} canManage={vm.canManage} />
      <DeleteNoticeBanner del={del} />
      <RenameArchiveNotice vm={lifecycle} />
      {folder ? (
        <ProjectFolderDetail
          vm={vm}
          folder={folder}
          lifecycle={lifecycle}
          onMove={(repo) => move.openFor(repo, folder)}
          onDelete={() => del.openFor(folder)}
        />
      ) : (
        <ProjectFolderList
          vm={vm}
          lifecycle={lifecycle}
          onCreate={create.openDialog}
        />
      )}
      {vm.status === 'ready' && vm.error ? (
        <p className="error-text pf-inline-error" role="alert">
          {vm.error}
        </p>
      ) : null}
      <NewProjectDialog vm={create} teamName={vm.groupName} />
      <MoveRepositoryDialog
        vm={move}
        targets={
          move.source
            ? moveTargets(vm.folders, move.source.deliveryProjectId)
            : []
        }
      />
      <DeleteProjectDialog vm={del} />
      <RenameArchiveDialogs vm={lifecycle} />
    </div>
  );
}

export interface ProjectExplorerSlot {
  count: number | null;
  folderOpen: boolean;
  panel: ReactNode;
  createProject: (() => void) | null;
}

export function ProjectExplorerHost({
  groupId,
  groupName,
  qaChecklistsEnabled,
  initialFolderId,
  openNewProjectOnArrival = false,
  children,
}: Readonly<{
  groupId: string;
  groupName: string;
  qaChecklistsEnabled: boolean;
  initialFolderId?: string | null;
  openNewProjectOnArrival?: boolean;
  children: (explorer: ProjectExplorerSlot) => ReactNode;
}>) {
  const vm = useProjectFoldersViewModel({
    groupId,
    groupName,
    qaChecklistsEnabled,
    initialFolderId,
  });
  const create = useCreateProjectFolderViewModel({
    groupId: vm.groupId,
    onCreated: vm.reload,
    openOnArrival: openNewProjectOnArrival,
    canCreate: vm.canCreateProject,
  });
  return (
    <>
      {children({
        count: vm.count,
        folderOpen: vm.selected !== null,
        panel: <ProjectExplorer vm={vm} create={create} />,
        createProject: vm.canCreateProject ? create.openDialog : null,
      })}
    </>
  );
}
