'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { requirementCountLabel } from '@/features/checklists';
import { createRepositoryHref } from '@/features/groups';
import type { RenameArchiveViewModel } from '@/features/groups/rename-archive';
import { LoadingRows } from '@/features/groups/workspace';
import type { AppRole } from '@/shared/api/contracts';

import {
  emptyProjectsCopy,
  folderFeatureGate,
  folderBoardHref,
  folderLandingProjectId,
  projectDashboardHref,
  repoDisplayName,
  repositoryCountLabel,
  type FolderFeatureGate,
} from '../model/project-folder-rules';
import type {
  ProjectFolder,
  UnfiledProject,
} from '../model/project-folder-types';
import type { ProjectFoldersViewModel } from '../view-models/use-project-folders-view-model';
import { useProjectsLayout } from '../view-models/use-projects-layout';
import {
  AddFeatureButton,
  AddRepositoryAction,
  FeatureNudge,
} from './feature-gate';
import {
  ChecklistIcon,
  ChevronIcon,
  FolderIcon,
  InboxIcon,
  PlusIcon,
  SlidersIcon,
} from './project-folder-icons';
import { RepoChip } from './repo-chip';

function FolderMeta({
  folder,
  requirementCounts,
}: Readonly<{
  folder: ProjectFolder;
  requirementCounts: Record<string, number> | null;
}>) {
  const count = requirementCounts
    ? (requirementCounts[folder.deliveryProjectId] ?? 0)
    : null;
  return (
    <span className="pf-card__meta">
      <span>{repositoryCountLabel(folder.repositories.length)}</span>
      {count === null ? null : (
        <span
          className={`pf-card__checklists${count === 0 ? ' pf-card__checklists--none' : ''}`}
        >
          <ChecklistIcon />
          {requirementCountLabel(count)}
        </span>
      )}
    </span>
  );
}

interface FolderItemProps {
  folder: ProjectFolder;
  requirementCounts: Record<string, number> | null;
  gate: FolderFeatureGate;
  addRepositoryHref: string;
  onOpen: () => void;
  onAddFeature: () => void;
}

function FolderOpen({
  folder,
  onOpen,
  children,
}: Readonly<{
  folder: ProjectFolder;
  onOpen: () => void;
  children: ReactNode;
}>) {
  const landingId = folderLandingProjectId(folder);
  return landingId ? (
    <Link className="pf-card__open" href={projectDashboardHref(landingId)}>
      {children}
    </Link>
  ) : (
    <button type="button" className="pf-card__open" onClick={onOpen}>
      {children}
    </button>
  );
}

function FolderFace({
  folder,
  requirementCounts,
}: Readonly<Pick<FolderItemProps, 'folder' | 'requirementCounts'>>) {
  return (
    <>
      <span className="pf-card__icon">
        <FolderIcon />
      </span>
      <span className="pf-card__text">
        <span className="pf-card__name" title={folder.name}>
          {folder.name}
        </span>
        <FolderMeta folder={folder} requirementCounts={requirementCounts} />
      </span>
    </>
  );
}

function ManageButton({
  folder,
  onOpen,
}: Readonly<Pick<FolderItemProps, 'folder' | 'onOpen'>>) {
  return (
    <button
      type="button"
      className="pf-card__manage"
      aria-label={'Manage ' + folder.name}
      title="Manage"
      onClick={onOpen}
    >
      <SlidersIcon />
      <span className="pf-card__manage-label">Manage</span>
    </button>
  );
}

function AddRepositoryLink({
  folder,
  gate,
  addRepositoryHref,
}: Readonly<Pick<FolderItemProps, 'folder' | 'gate' | 'addRepositoryHref'>>) {
  if (gate.addRepository !== 'enabled') return null;
  return (
    <AddRepositoryAction
      state="enabled"
      href={addRepositoryHref}
      className="pf-card__manage pf-card__add"
      ariaLabel={'Add repository to ' + folder.name}
      showLabel={false}
    />
  );
}

function FolderRow(props: Readonly<FolderItemProps>) {
  const { folder, requirementCounts, gate, onOpen, onAddFeature } = props;
  return (
    <li className="pf-card">
      <div className="pf-card__head">
        <FolderOpen folder={folder} onOpen={onOpen}>
          <FolderFace folder={folder} requirementCounts={requirementCounts} />
          <span className="pf-card__chevron">
            <ChevronIcon />
          </span>
        </FolderOpen>
        <ManageButton folder={folder} onOpen={onOpen} />
        <AddRepositoryLink {...props} />
      </div>
      {gate.featureNudge ? (
        <FeatureNudge
          projectName={folder.name}
          boardHref={folderBoardHref(folder)}
          onAddFeature={onAddFeature}
          className="pf-nudge pf-card__foot"
        />
      ) : null}
    </li>
  );
}

const TILE_REPOSITORIES = 3;

function TileRepositories({ folder }: Readonly<{ folder: ProjectFolder }>) {
  const { repositories } = folder;
  if (repositories.length === 0) return null;
  const more = repositories.length - TILE_REPOSITORIES;
  return (
    <ul
      className="pf-tile__repos"
      aria-label={`Repositories in ${folder.name}`}
    >
      {repositories.slice(0, TILE_REPOSITORIES).map((repository) => (
        <li key={repository.repositoryId}>{repoDisplayName(repository)}</li>
      ))}
      {more > 0 ? <li className="pf-tile__more">and {more} more</li> : null}
    </ul>
  );
}

function FolderTile(props: Readonly<FolderItemProps>) {
  const { folder, requirementCounts, gate, onOpen, onAddFeature } = props;
  const canAdd = gate.featureNudge || gate.addRepository === 'enabled';
  return (
    <li className="pf-card pf-tile">
      <FolderOpen folder={folder} onOpen={onOpen}>
        <FolderFace folder={folder} requirementCounts={requirementCounts} />
      </FolderOpen>
      <ManageButton folder={folder} onOpen={onOpen} />
      <TileRepositories folder={folder} />
      {canAdd ? (
        <div className="pf-tile__foot">
          {gate.featureNudge ? (
            <AddFeatureButton
              projectName={folder.name}
              boardHref={folderBoardHref(folder)}
              onAddFeature={onAddFeature}
            />
          ) : null}
          <AddRepositoryLink {...props} />
        </div>
      ) : null}
    </li>
  );
}

function UnfiledGroup({
  unfiled,
  appRole,
}: Readonly<{ unfiled: UnfiledProject[]; appRole: AppRole | null }>) {
  if (unfiled.length === 0) return null;
  return (
    <section className="pf-unfiled" aria-labelledby="pf-unfiled-title">
      <h4 className="pf-subhead" id="pf-unfiled-title">
        <InboxIcon size={14} />
        Unfiled
        <span className="group-section-count">{unfiled.length}</span>
      </h4>
      <p className="pf-unfiled__lede">
        Repositories that are not in a Project yet. They work as before.
      </p>
      <ul className="pf-chips">
        {unfiled.map((project) => (
          <li key={project.id}>
            <RepoChip
              name={project.name}
              repoFullName={project.repoFullName}
              role={project.role}
              projectId={project.id}
              appRole={appRole}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ArchivedProjects({
  vm,
  lifecycle,
}: Readonly<{
  vm: ProjectFoldersViewModel;
  lifecycle: RenameArchiveViewModel;
}>) {
  if (vm.archivedProjects.length === 0) return null;
  return (
    <details className="pf-archived">
      <summary>
        Archived
        <span className="group-section-count">
          {vm.archivedProjects.length}
        </span>
      </summary>
      <ul className="pf-repos">
        {vm.archivedProjects.map(({ deliveryProjectId: id, name }) => (
          <li key={id} className="pf-repo">
            <span className="pf-archived__name">{name}</span>
            {vm.canManage ? (
              <button
                type="button"
                className="ghost-button"
                disabled={lifecycle.busyId !== null}
                aria-label={'Restore ' + name}
                onClick={() =>
                  void lifecycle.restore({ kind: 'project', id, name })
                }
              >
                {lifecycle.busyId === id ? 'Restoring…' : 'Restore'}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function ExplorerError({
  message,
  onRetry,
}: Readonly<{ message: string; onRetry: () => void }>) {
  return (
    <div className="hier-state" role="alert">
      <h4 className="hier-state-title">Projects did not load</h4>
      <p className="hier-state-text">{message}</p>
      <button type="button" className="ghost-button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

function EmptyExplorer({
  vm,
  onCreate,
}: Readonly<{ vm: ProjectFoldersViewModel; onCreate: () => void }>) {
  const lead = emptyProjectsCopy(vm);
  return (
    <div className="hier-state">
      <span className="hier-state-icon" aria-hidden="true">
        <FolderIcon size={20} />
      </span>
      <h4 className="hier-state-title">No Projects yet</h4>
      <p className="hier-state-text">
        A Project groups the repositories that ship together, such as a frontend
        and its backend.
        {lead ? ` ${lead}` : ''}
      </p>
      {vm.canCreateProject ? (
        <button type="button" className="primary-button" onClick={onCreate}>
          <PlusIcon />
          Create the first Project
        </button>
      ) : null}
    </div>
  );
}

export function ProjectFolderList({
  vm,
  lifecycle,
  onCreate,
}: Readonly<{
  vm: ProjectFoldersViewModel;
  lifecycle: RenameArchiveViewModel;
  onCreate: () => void;
}>) {
  const [layout] = useProjectsLayout();
  if (vm.status === 'loading') return <LoadingRows rows={3} />;
  if (vm.status === 'error') {
    return <ExplorerError message={vm.error ?? ''} onRetry={vm.reload} />;
  }
  if (vm.folders.length === 0 && vm.unfiled.length === 0) {
    return (
      <>
        <EmptyExplorer vm={vm} onCreate={onCreate} />
        <ArchivedProjects vm={vm} lifecycle={lifecycle} />
      </>
    );
  }
  const Item = layout === 'cards' ? FolderTile : FolderRow;
  return (
    <div className="pf-list-screen">
      {vm.folders.length > 0 ? (
        <ul
          className={layout === 'cards' ? 'pf-list pf-list--cards' : 'pf-list'}
        >
          {vm.folders.map((folder) => (
            <Item
              key={folder.deliveryProjectId}
              folder={folder}
              requirementCounts={vm.requirementCounts}
              gate={folderFeatureGate(folder, vm)}
              addRepositoryHref={createRepositoryHref(
                vm.groupId,
                folder.deliveryProjectId,
              )}
              onOpen={() => vm.openFolder(folder.deliveryProjectId)}
              onAddFeature={() =>
                vm.requestNewFeature(folder.deliveryProjectId)
              }
            />
          ))}
        </ul>
      ) : (
        <p className="pf-note">No Projects yet. Everything below is unfiled.</p>
      )}
      <UnfiledGroup unfiled={vm.unfiled} appRole={vm.appRole} />
      <ArchivedProjects vm={vm} lifecycle={lifecycle} />
    </div>
  );
}
