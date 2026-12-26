'use client';

import './repository-import.css';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import { REPOSITORY_IMPORT_FORBIDDEN_MESSAGE } from '@/features/groups';
import { TeamPageShell } from '@/features/teams/shell';
import type { AppRole, ImportableRepository } from '@/shared/api/contracts';
import { PagePath } from '@/shared/layout/page-strip';

import { studioCreateGates } from '../../studio/model/role-gate-rules';
import {
  addButtonLabel,
  MAX_IMPORT_SELECTION,
  NEW_PROJECT,
  repositoryNote,
} from '../model/repository-import-rules';
import {
  useRepositoryImportViewModel,
  type RepositoryImportViewModel,
} from '../view-models/use-repository-import-view-model';

export function RepositoryImportPage() {
  return (
    <TeamPageShell
      loadingLabel="Loading repositories"
      path="/workflows/import"
      heading={{ title: () => 'Add existing repositories' }}
    >
      {({ team, session }) => (
        <>
          <PagePath items={[{ label: 'Projects', href: '/workflows' }]} />
          <RepositoryImport
            key={team.id}
            groupId={team.id}
            teamName={team.name}
            appRole={session?.appRole}
          />
        </>
      )}
    </TeamPageShell>
  );
}

function RepositoryImport({
  groupId,
  teamName,
  appRole,
}: Readonly<{
  groupId: string;
  teamName: string;
  appRole: AppRole | null | undefined;
}>) {
  const gates = studioCreateGates(appRole, false);
  if (!gates.canImportRepositories) {
    return (
      <p className="repo-import__note" role="status">
        {REPOSITORY_IMPORT_FORBIDDEN_MESSAGE}
      </p>
    );
  }
  return (
    <RepositoryImportForm
      groupId={groupId}
      teamName={teamName}
      appRole={appRole}
      canStartProject={gates.canCreateProjects}
    />
  );
}

function RepositoryImportForm({
  groupId,
  teamName,
  appRole,
  canStartProject,
}: Readonly<{
  groupId: string;
  teamName: string;
  appRole: AppRole | null | undefined;
  canStartProject: boolean;
}>) {
  const search = useSearchParams();
  const vm = useRepositoryImportViewModel({
    groupId,
    appRole,
    canStartProject,
    initialProjectId: search.get('project'),
  });

  return (
    <form
      className="repo-import"
      onSubmit={(event) => {
        event.preventDefault();
        void vm.add();
      }}
    >
      <Destination vm={vm} teamName={teamName} />
      <p className="repo-import__note">
        Your team gets the Board, code and commits straight away. Nothing
        changes in GitHub until you set up the pipeline.
      </p>
      {vm.error ? (
        <p className="repo-import__alert" role="alert">
          {vm.error}{' '}
          {vm.status === 'error' ? (
            <button type="button" className="inline-link" onClick={vm.retry}>
              Try again
            </button>
          ) : null}
        </p>
      ) : null}
      <Failures vm={vm} />
      {vm.status === 'error' ? null : <RepositoryList vm={vm} />}
    </form>
  );
}

function Destination({
  vm,
  teamName,
}: Readonly<{ vm: RepositoryImportViewModel; teamName: string }>) {
  const adding = vm.status === 'adding';
  return (
    <div className="repo-import__into">
      <label className="repo-import__field">
        <span>Add to</span>
        <select
          value={vm.destination}
          disabled={adding}
          onChange={(event) => vm.setDestination(event.target.value)}
        >
          {vm.canStartProject ? (
            <option value={NEW_PROJECT}>New project in {teamName}</option>
          ) : (
            <option value="" disabled>
              Choose a project
            </option>
          )}
          {vm.projects.map((project) => (
            <option
              key={project.id}
              value={project.id}
              disabled={project.disabled}
            >
              {project.label}
            </option>
          ))}
        </select>
      </label>
      {vm.destination === NEW_PROJECT ? (
        <input
          className="repo-import__name"
          aria-label="Project name"
          placeholder="Project name"
          maxLength={80}
          value={vm.projectName}
          disabled={adding}
          onChange={(event) => vm.setProjectName(event.target.value)}
        />
      ) : null}
      <span className="repo-import__actions">
        <Link className="ghost-button" href={vm.doneHref}>
          Cancel
        </Link>
        <button type="submit" className="primary-button" disabled={!vm.canAdd}>
          {addButtonLabel(vm.selected.length, adding)}
        </button>
      </span>
    </div>
  );
}

function Failures({ vm }: Readonly<{ vm: RepositoryImportViewModel }>) {
  if (vm.failures.length === 0) return null;
  return (
    <div className="repo-import__alert" role="alert">
      <p>These were not added:</p>
      <ul>
        {vm.failures.map((item) => (
          <li key={item.repoFullName}>
            <code>{item.repoFullName}</code> {item.error}
          </li>
        ))}
      </ul>
      <Link href={vm.doneHref}>Open the project</Link>
    </div>
  );
}

function emptyListCopy(vm: RepositoryImportViewModel): string {
  if (vm.query.trim()) return 'No repository matches your search.';
  return 'Your GitHub account cannot open any repository here yet.';
}

function RepositoryList({ vm }: Readonly<{ vm: RepositoryImportViewModel }>) {
  if (vm.status === 'loading') {
    return (
      <p className="repo-import__note" role="status">
        Reading your repositories from GitHub…
      </p>
    );
  }
  return (
    <fieldset
      className="repo-import__list"
      disabled={vm.status === 'adding'}
      aria-label="Repositories"
    >
      <input
        type="search"
        className="repo-import__search"
        aria-label="Search repositories"
        placeholder={
          vm.owner
            ? `Search repositories in ${vm.owner}`
            : 'Search repositories'
        }
        value={vm.query}
        onChange={(event) => vm.setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault();
        }}
      />
      {vm.repositories.length === 0 ? (
        <p className="repo-import__empty" role="status">
          {emptyListCopy(vm)}
        </p>
      ) : (
        <ul>
          {vm.repositories.map((item) => (
            <RepositoryRow
              key={item.repoFullName}
              item={item}
              checked={vm.selected.includes(item.repoFullName)}
              full={vm.selected.length >= MAX_IMPORT_SELECTION}
              onToggle={() => vm.toggle(item.repoFullName)}
            />
          ))}
        </ul>
      )}
      {vm.truncated ? (
        <p className="repo-import__empty">
          Only the first repositories are listed. Ask an admin if yours is
          missing.
        </p>
      ) : null}
    </fieldset>
  );
}

function pushedOn(pushedAt: string | null): string {
  if (!pushedAt) return '';
  return new Date(pushedAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function RepositoryRow({
  item,
  checked,
  full,
  onToggle,
}: Readonly<{
  item: ImportableRepository;
  checked: boolean;
  full: boolean;
  onToggle: () => void;
}>) {
  const note = repositoryNote(item);
  return (
    <li>
      <label className="repo-import__row" data-checked={checked}>
        <input
          type="checkbox"
          checked={checked}
          disabled={item.tracked || item.empty || (full && !checked)}
          onChange={onToggle}
        />
        <code>{item.name}</code>
        <span className="repo-import__meta">
          {note ?? pushedOn(item.pushedAt)}
        </span>
      </label>
    </li>
  );
}
