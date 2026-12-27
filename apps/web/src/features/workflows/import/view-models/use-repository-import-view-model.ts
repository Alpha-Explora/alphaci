'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useCapabilities } from '@/features/capabilities/current';
import type {
  AppRole,
  ImportableRepository,
  ImportedRepository,
} from '@/shared/api/contracts';

import {
  projectChoiceEntries,
  type ProjectChoiceEntry,
} from '../../studio/model/create-target-rules';
import {
  isProjectNameTakenError,
  PROJECT_NAME_TAKEN_MESSAGE,
} from '../../studio/model/project-name-rules';
import { roleGateErrorMessage } from '../../studio/model/role-gate-rules';
import { useTeamProjectOptions } from '../../studio/view-models/use-team-project-options';
import {
  getImportableRepositories,
  importRepositories,
} from '../data/repository-import-api';
import {
  filterRepositories,
  EMPTY_LISTING,
  importDestination,
  importRequest,
  notAdded,
  projectFolderHref,
  toggleSelection,
  type RepositoryListing,
} from '../model/repository-import-rules';

export type RepositoryImportStatus = 'loading' | 'ready' | 'error' | 'adding';

export interface RepositoryImportViewModel {
  status: RepositoryImportStatus;
  error: string | null;
  owner: string | null;
  truncated: boolean;
  query: string;
  setQuery: (query: string) => void;
  repositories: ImportableRepository[];
  selected: string[];
  toggle: (repoFullName: string) => void;
  canStartProject: boolean;
  projects: ProjectChoiceEntry[];
  destination: string;
  setDestination: (destination: string) => void;
  projectName: string;
  setProjectName: (name: string) => void;
  canAdd: boolean;
  failures: ImportedRepository[];
  doneHref: string;
  add: () => Promise<void>;
  retry: () => void;
}

export function useRepositoryImportViewModel(options: {
  groupId: string;
  appRole: AppRole | null | undefined;
  canStartProject: boolean;
  initialProjectId: string | null;
}): RepositoryImportViewModel {
  const { groupId, appRole, canStartProject, initialProjectId } = options;
  const router = useRouter();
  const { qaChecklistsEnabled } = useCapabilities();
  const [status, setStatus] = useState<RepositoryImportStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [listing, setListing] = useState<RepositoryListing>(EMPTY_LISTING);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(initialProjectId);
  const [typedName, setTypedName] = useState<string | null>(null);
  const [failures, setFailures] = useState<ImportedRepository[]>([]);
  const [addedTo, setAddedTo] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const teamProjects = useTeamProjectOptions({
    groupId,
    enabled: true,
    featureRuleOn: qaChecklistsEnabled,
  });
  const projects = useMemo(
    () => projectChoiceEntries(teamProjects.options, appRole),
    [teamProjects.options, appRole],
  );

  useEffect(() => {
    let active = true;
    getImportableRepositories()
      .then((response) => {
        if (!active) return;
        setListing(response);
        setStatus('ready');
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(
          roleGateErrorMessage(cause, 'The repositories could not be loaded'),
        );
        setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [nonce]);

  const { destination, projectName, complete } = importDestination({
    picked,
    typedName,
    selected,
    canStartProject,
  });
  const canAdd = status === 'ready' && complete;

  const toggle = useCallback((repoFullName: string) => {
    setSelected((current) => toggleSelection(current, repoFullName));
  }, []);

  const retry = useCallback(() => {
    setStatus('loading');
    setError(null);
    setNonce((value) => value + 1);
  }, []);

  async function add() {
    if (!canAdd) return;
    setStatus('adding');
    setError(null);
    setFailures([]);
    try {
      const response = await importRepositories(
        importRequest({
          selected,
          workspaceId: groupId,
          destination,
          projectName,
        }),
      );
      const refused = notAdded(response.items);
      if (refused.length === 0) {
        router.push(projectFolderHref(groupId, response.deliveryProjectId));
        return;
      }
      setFailures(refused);
      setSelected([]);
      if (response.deliveryProjectId) {
        setAddedTo(response.deliveryProjectId);
        setPicked(response.deliveryProjectId);
        teamProjects.retry();
      }
      retry();
    } catch (cause: unknown) {
      setError(
        isProjectNameTakenError(cause)
          ? PROJECT_NAME_TAKEN_MESSAGE
          : roleGateErrorMessage(cause, 'The repositories could not be added'),
      );
      setStatus('ready');
    }
  }

  return {
    status,
    error,
    owner: listing.owner,
    truncated: listing.truncated,
    query,
    setQuery,
    repositories: filterRepositories(listing.items, query),
    selected,
    toggle,
    canStartProject,
    projects,
    destination,
    setDestination: setPicked,
    projectName,
    setProjectName: setTypedName,
    canAdd,
    failures,
    doneHref: projectFolderHref(groupId, addedTo ?? initialProjectId),
    add,
    retry,
  };
}
