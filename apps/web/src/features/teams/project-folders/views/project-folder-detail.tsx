'use client';

import Link from 'next/link';
import { Children, useId, useState, type ReactNode } from 'react';

import { PageTitle } from '@/shared/layout/page-strip';
import { ProjectStories } from '@/features/checklists/board';
import {
  canManageProjectMembers,
  createRepositoryHref,
  importRepositoriesHref,
  PROJECT_MEMBERS_ANCHOR,
  projectStatusLabel,
  projectStatusVariant,
} from '@/features/groups';
import { ProjectMembersSection } from '@/features/groups/project-members';
import type { RenameArchiveViewModel } from '@/features/groups/rename-archive';

import {
  FEATURES_REQUIRED_NOTE,
  emptyRepositoriesCopy,
  folderBoardHref,
  folderFeatureGate,
  repoDisplayName,
  repositoryCountLabel,
  studioLinkFor,
  verifyProjectId,
  type FolderFeatureGate,
} from '../model/project-folder-rules';
import type {
  FolderRepository,
  ProjectFolder,
} from '../model/project-folder-types';
import type { ProjectFoldersViewModel } from '../view-models/use-project-folders-view-model';
import { AddRepositoryAction, FeaturesRequiredNote } from './feature-gate';
import { BackIcon, PeopleIcon, StudioIcon } from './project-folder-icons';
import { RepoChip } from './repo-chip';

function scrollToMembers() {
  const reduce = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  document
    .getElementById(PROJECT_MEMBERS_ANCHOR)
    ?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
}

function MoreActions({ children }: Readonly<{ children: ReactNode }>) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const actions = Children.toArray(children);
  if (actions.length < 2) return actions;
  return (
    <>
      <button
        type="button"
        className="ghost-button pf-more__toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? 'Fewer actions' : 'More actions'}
      </button>
      <div className="pf-more" id={id} data-open={open}>
        {actions}
      </div>
    </>
  );
}

function RenameProjectButton({ onClick }: Readonly<{ onClick: () => void }>) {
  return (
    <button type="button" className="ghost-button" onClick={onClick}>
      Rename Project
    </button>
  );
}

function studioLinkOf(vm: ProjectFoldersViewModel, folder: ProjectFolder) {
  if (!vm.canVerifyInQaStudio || !canOpenProjectQa(vm, folder)) return null;
  const projectId = verifyProjectId(folder);
  return projectId ? studioLinkFor(vm.appRole, projectId) : null;
}

function DetailActions({
  vm,
  folder,
  gate,
  noteId,
  onRename,
}: Readonly<{
  vm: ProjectFoldersViewModel;
  folder: ProjectFolder;
  gate: FolderFeatureGate;
  noteId: string;
  onRename: () => void;
}>) {
  const studio = studioLinkOf(vm, folder);
  const members = canManageProjectMembers(vm.appRole);
  if (!studio && !members && gate.addRepository === 'hidden') return null;
  return (
    <div className="pf-detail__actions">
      <MoreActions>
        {studio ? (
          <Link className="ghost-button" href={studio.href}>
            <StudioIcon />
            {studio.label}
          </Link>
        ) : null}
        {members ? (
          <button
            type="button"
            className="ghost-button"
            aria-controls={PROJECT_MEMBERS_ANCHOR}
            onClick={scrollToMembers}
          >
            <PeopleIcon />
            Members
          </button>
        ) : null}
        {vm.canManage ? <RenameProjectButton onClick={onRename} /> : null}
        {gate.addRepository === 'enabled' ? (
          <Link
            className="ghost-button"
            href={importRepositoriesHref(vm.groupId, folder.deliveryProjectId)}
          >
            Import existing
          </Link>
        ) : null}
      </MoreActions>
      <AddRepositoryAction
        state={gate.addRepository}
        href={createRepositoryHref(vm.groupId, folder.deliveryProjectId)}
        className="primary-button"
        noteId={noteId}
      />
    </div>
  );
}

function FeatureGateBanner({
  folder,
  gate,
  noteId,
}: Readonly<{
  folder: ProjectFolder;
  gate: FolderFeatureGate;
  noteId: string;
}>) {
  if (gate.addRepository !== 'blocked' || folder.repositories.length === 0)
    return null;
  return (
    <FeaturesRequiredNote
      id={noteId}
      className="pf-gate-note pf-gate-note--banner"
    />
  );
}

function RepositoryActions({
  repo,
  lifecycle,
}: Readonly<{ repo: FolderRepository; lifecycle: RenameArchiveViewModel }>) {
  const target = {
    kind: 'repository',
    id: repo.repositoryId,
    name: repoDisplayName(repo),
  } as const;
  if (repo.status === 'archived') {
    return (
      <button
        type="button"
        className="ghost-button"
        disabled={lifecycle.busyId !== null}
        aria-label={'Restore ' + target.name}
        onClick={() => void lifecycle.restore(target)}
      >
        {lifecycle.busyId === target.id ? 'Restoring…' : 'Restore'}
      </button>
    );
  }
  return (
    <>
      <button
        type="button"
        className="ghost-button"
        aria-label={'Rename ' + target.name}
        onClick={() => lifecycle.start('rename', target)}
      >
        Rename
      </button>
      <button
        type="button"
        className="ghost-button"
        aria-label={'Archive ' + target.name}
        onClick={() => lifecycle.start('archive', target)}
      >
        Archive
      </button>
    </>
  );
}

function RepositoryBadge({ repo }: Readonly<{ repo: FolderRepository }>) {
  if (repo.status === 'archived') {
    return <span className="pf-pill">Archived</span>;
  }
  return repo.project ? (
    <span
      className={`project-status-badge ${projectStatusVariant(repo.project.status)}`}
    >
      {projectStatusLabel(repo.project.status)}
    </span>
  ) : (
    <span className="pf-repo__unlinked">No AlphaCI project</span>
  );
}

function RepositoryRow({
  repo,
  vm,
  lifecycle,
  canMove,
  onMove,
}: Readonly<{
  repo: FolderRepository;
  vm: ProjectFoldersViewModel;
  lifecycle: RenameArchiveViewModel;
  canMove: boolean;
  onMove: () => void;
}>) {
  return (
    <li className="pf-repo">
      <div className="pf-repo__main">
        <RepoChip
          name={repo.name}
          repoFullName={repo.repoFullName}
          role={repo.project?.role ?? null}
          projectId={repo.project?.id ?? null}
          appRole={vm.appRole}
        />
        {repo.repoFullName ? (
          <code className="pf-repo__full">{repo.repoFullName}</code>
        ) : null}
      </div>
      <div className="pf-repo__aside">
        <RepositoryBadge repo={repo} />
        {canMove ? (
          <button
            type="button"
            className="ghost-button"
            onClick={onMove}
            aria-label={`Move ${repo.name} to another Project`}
          >
            Move
          </button>
        ) : null}
        {vm.canManage ? (
          <RepositoryActions repo={repo} lifecycle={lifecycle} />
        ) : null}
      </div>
    </li>
  );
}

function EmptyRepositories({
  vm,
  gate,
  noteId,
}: Readonly<{
  vm: ProjectFoldersViewModel;
  gate: FolderFeatureGate;
  noteId: string;
}>) {
  return (
    <div className="pf-empty-folder">
      <p id={noteId}>
        {gate.addRepository === 'blocked'
          ? FEATURES_REQUIRED_NOTE
          : emptyRepositoriesCopy(vm.canCreateRepository)}
      </p>
    </div>
  );
}

function canOpenProjectQa(
  vm: ProjectFoldersViewModel,
  folder: ProjectFolder,
): boolean {
  return (
    vm.canManageRequirements ||
    (vm.requirementCounts !== null &&
      Object.hasOwn(vm.requirementCounts, folder.deliveryProjectId))
  );
}

function ProjectQaSection({
  vm,
  folder,
}: Readonly<{ vm: ProjectFoldersViewModel; folder: ProjectFolder }>) {
  if (!vm.qaChecklistsEnabled || !canOpenProjectQa(vm, folder)) return null;
  return (
    <section className="pf-detail__block" aria-labelledby="pf-qa-title">
      <h2 className="pf-subhead" id="pf-qa-title">
        Features and stories
      </h2>
      <ProjectStories
        boardHref={folderBoardHref(folder)}
        deliveryProjectId={folder.deliveryProjectId}
        appRole={vm.appRole}
        newFeatureRequest={
          vm.newFeatureRequest?.deliveryProjectId === folder.deliveryProjectId
            ? vm.newFeatureRequest.nonce
            : 0
        }
        onFeatureCount={(count) =>
          vm.noteFeatureCount(folder.deliveryProjectId, count)
        }
      />
    </section>
  );
}

function ProjectFolderDangerZone({
  folder,
  onArchive,
  onDelete,
}: Readonly<{
  folder: ProjectFolder;
  onArchive: () => void;
  onDelete: () => void;
}>) {
  return (
    <section
      className="pf-detail__block pf-danger"
      aria-labelledby="pf-danger-title"
    >
      <h2 className="pf-subhead" id="pf-danger-title">
        Danger zone
      </h2>
      <div className="pf-danger__row">
        <p className="pf-note">
          Archive {folder.name}. It leaves this page until someone restores it.
        </p>
        <button type="button" className="ghost-button" onClick={onArchive}>
          Archive Project
        </button>
      </div>
      <div className="pf-danger__row">
        <p className="pf-note">
          Delete {folder.name} and every repository inside it. This cannot be
          undone.
        </p>
        <button type="button" className="pf-delete-submit" onClick={onDelete}>
          Delete Project
        </button>
      </div>
    </section>
  );
}

export function ProjectFolderDetail({
  vm,
  folder,
  lifecycle,
  onMove,
  onDelete,
}: Readonly<{
  vm: ProjectFoldersViewModel;
  folder: ProjectFolder;
  lifecycle: RenameArchiveViewModel;
  onMove: (repository: FolderRepository) => void;
  onDelete: () => void;
}>) {
  const canMove = vm.canManage && vm.folders.length > 1;
  const gate = folderFeatureGate(folder, vm);
  const noteId = useId();
  const repositories = [...folder.repositories, ...folder.archivedRepositories];
  const target = {
    kind: 'project',
    id: folder.deliveryProjectId,
    name: folder.name,
    repositories: folder.repositories.length,
  } as const;
  return (
    <div className="pf-detail">
      <div className="group-section-head pf-detail__head">
        <button type="button" className="pf-back" onClick={vm.closeFolder}>
          <BackIcon />
          All Projects
        </button>
      </div>
      <div className="pf-detail__title-row">
        <div>
          <PageTitle className="pf-detail__title">{folder.name}</PageTitle>
          <p className="pf-detail__meta">
            {vm.groupName} · {repositoryCountLabel(folder.repositories.length)}
          </p>
        </div>
        <DetailActions
          vm={vm}
          folder={folder}
          gate={gate}
          noteId={noteId}
          onRename={() => lifecycle.start('rename', target)}
        />
      </div>
      <FeatureGateBanner folder={folder} gate={gate} noteId={noteId} />

      <section className="pf-detail__block" aria-labelledby="pf-repos-title">
        <h2 className="pf-subhead" id="pf-repos-title">
          Repositories
        </h2>
        {repositories.length === 0 ? (
          <EmptyRepositories vm={vm} gate={gate} noteId={noteId} />
        ) : (
          <ul className="pf-repos">
            {repositories.map((repo) => (
              <RepositoryRow
                key={repo.repositoryId}
                repo={repo}
                vm={vm}
                lifecycle={lifecycle}
                canMove={canMove && repo.status !== 'archived'}
                onMove={() => onMove(repo)}
              />
            ))}
          </ul>
        )}
      </section>

      <ProjectMembersSection
        groupId={vm.groupId}
        deliveryProjectId={folder.deliveryProjectId}
        appRole={vm.appRole}
        layout="section"
      />

      <ProjectQaSection vm={vm} folder={folder} />

      {vm.canManage ? (
        <ProjectFolderDangerZone
          folder={folder}
          onArchive={() => lifecycle.start('archive', target)}
          onDelete={onDelete}
        />
      ) : null}
    </div>
  );
}
