'use client';

import Link from 'next/link';
import { useId } from 'react';

import { PageTitle } from '@/shared/layout/page-strip';
import { ProjectStories } from '@/features/checklists/board';
import {
  canManageProjectMembers,
  importRepositoriesHref,
  PROJECT_MEMBERS_ANCHOR,
  projectStatusLabel,
  projectStatusVariant,
} from '@/features/groups';
import { ProjectMembersSection } from '@/features/groups/project-members';
import type { AppRole } from '@/shared/api/contracts';

import {
  FEATURES_REQUIRED_NOTE,
  createRepositoryHref,
  emptyRepositoriesCopy,
  folderBoardHref,
  folderFeatureGate,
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

function offersRepositories(gate: FolderFeatureGate): boolean {
  return gate.importRepositories || gate.addRepository !== 'hidden';
}

function ImportExistingLink({
  offered,
  href,
}: Readonly<{ offered: boolean; href: string }>) {
  if (!offered) return null;
  return (
    <Link className="ghost-button" href={href}>
      Import existing
    </Link>
  );
}

function DetailActions({
  vm,
  folder,
  gate,
  noteId,
}: Readonly<{
  vm: ProjectFoldersViewModel;
  folder: ProjectFolder;
  gate: FolderFeatureGate;
  noteId: string;
}>) {
  const verifyId =
    vm.canVerifyInQaStudio && canOpenProjectQa(vm, folder)
      ? verifyProjectId(folder)
      : null;
  const studio = verifyId ? studioLinkFor(vm.appRole, verifyId) : null;
  const members = canManageProjectMembers(vm.appRole);
  if (!studio && !members && !offersRepositories(gate)) return null;
  return (
    <div className="pf-detail__actions">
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
      <ImportExistingLink
        offered={gate.importRepositories}
        href={importRepositoriesHref(vm.groupId, folder.deliveryProjectId)}
      />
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

function RepositoryRow({
  repo,
  appRole,
  canMove,
  onMove,
}: Readonly<{
  repo: FolderRepository;
  appRole: AppRole | null;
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
          appRole={appRole}
        />
        {repo.repoFullName ? (
          <code className="pf-repo__full">{repo.repoFullName}</code>
        ) : null}
      </div>
      <div className="pf-repo__aside">
        {repo.project ? (
          <span
            className={`project-status-badge ${projectStatusVariant(repo.project.status)}`}
          >
            {projectStatusLabel(repo.project.status)}
          </span>
        ) : (
          <span className="pf-repo__unlinked">No AlphaCI project</span>
        )}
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
          : emptyRepositoriesCopy(vm)}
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
  onDelete,
}: Readonly<{ folder: ProjectFolder; onDelete: () => void }>) {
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
  onMove,
  onDelete,
}: Readonly<{
  vm: ProjectFoldersViewModel;
  folder: ProjectFolder;
  onMove: (repository: FolderRepository) => void;
  onDelete: () => void;
}>) {
  const canMove = vm.canManage && vm.folders.length > 1;
  const gate = folderFeatureGate(folder, vm);
  const noteId = useId();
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
        <DetailActions vm={vm} folder={folder} gate={gate} noteId={noteId} />
      </div>
      <FeatureGateBanner folder={folder} gate={gate} noteId={noteId} />

      <section className="pf-detail__block" aria-labelledby="pf-repos-title">
        <h2 className="pf-subhead" id="pf-repos-title">
          Repositories
        </h2>
        {folder.repositories.length === 0 ? (
          <EmptyRepositories vm={vm} gate={gate} noteId={noteId} />
        ) : (
          <ul className="pf-repos">
            {folder.repositories.map((repo) => (
              <RepositoryRow
                key={repo.repositoryId}
                repo={repo}
                appRole={vm.appRole}
                canMove={canMove}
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
        <ProjectFolderDangerZone folder={folder} onDelete={onDelete} />
      ) : null}
    </div>
  );
}
