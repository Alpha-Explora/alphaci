'use client';

import { useEffect, useState } from 'react';

import { projectsRepository } from '../../data/projects-repository';
import { toOverviewError } from '../../model/projects-rules';
import { workspacePermissionErrorMessage } from '../model/workspace-permission-errors';
import type {
  ProjectOverviewResponse,
  ProjectStatus,
} from '../../model/projects-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface ProjectDetailViewModel {
  overview: ProjectOverviewResponse | null;
  status: ProjectStatus;
  error: string | null;
  reload: () => void;
  enforcedOrg: string | undefined;
  isDeleting: boolean;
  deleteError: string | null;
  setDeleteError: (message: string | null) => void;
  confirmDelete: boolean;
  setConfirmDelete: (open: boolean) => void;
  deleteGithubRepoOptIn: boolean;
  setDeleteGithubRepoOptIn: (optIn: boolean) => void;
  deleteProviderResourcesOptIn: boolean;
  setDeleteProviderResourcesOptIn: (optIn: boolean) => void;
  deleteSonarProjectOptIn: boolean;
  setDeleteSonarProjectOptIn: (optIn: boolean) => void;
  confirmRepoNameInput: string;
  setConfirmRepoNameInput: (value: string) => void;
  disconnect: () => Promise<boolean>;
}

export function useProjectDetailViewModel(options: {
  projectId: string;
  enabled: boolean;
}): ProjectDetailViewModel {
  const { projectId, enabled } = options;

  const [overview, setOverview] = useState<ProjectOverviewResponse | null>(
    null,
  );
  const [status, setStatus] = useState<ProjectStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [enforcedOrg, setEnforcedOrg] = useState<string | undefined>(undefined);
  const [nonce, setNonce] = useState(0);

  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteGithubRepoOptIn, setDeleteGithubRepoOptIn] = useState(false);
  const [deleteProviderResourcesOptIn, setDeleteProviderResourcesOptIn] =
    useState(false);
  const [deleteSonarProjectOptIn, setDeleteSonarProjectOptIn] = useState(false);
  const [confirmRepoNameInput, setConfirmRepoNameInput] = useState('');

  const requests = useLatestRequestSequence();

  useEffect(() => {
    if (!enabled || !projectId) return;

    const lease = requests.begin();

    projectsRepository
      .overview(projectId)
      .then((response) => {
        if (!lease.isCurrent()) return;
        setOverview(response);
        setError(null);
        setStatus('ready');
      })
      .catch((cause: unknown) => {
        if (!lease.isCurrent()) return;
        setError(toOverviewError(cause));
        setStatus('error');
      });

    return () => lease.cancel();
  }, [projectId, enabled, nonce, requests]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    projectsRepository
      .enforcedOrg()
      .then((org) => {
        if (active) setEnforcedOrg(org);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [enabled]);

  async function disconnect(): Promise<boolean> {
    const project = overview?.project;
    if (!project) return false;

    setIsDeleting(true);
    setDeleteError(null);
    try {
      await projectsRepository.disconnect(
        project.id,
        {
          deleteGithubRepo: deleteGithubRepoOptIn,
          deleteProviderResources: deleteProviderResourcesOptIn,
          deleteSonarProject: deleteSonarProjectOptIn,
        },
        project.repoFullName,
      );
      return true;
    } catch (error) {
      setDeleteError(
        workspacePermissionErrorMessage(
          error,
          'The project could not be deleted. Please try again.',
        ),
      );
      setIsDeleting(false);
      return false;
    }
  }

  return {
    overview,
    status,
    error,
    reload: () => {
      setStatus('loading');
      setNonce((n) => n + 1);
    },
    enforcedOrg,
    isDeleting,
    deleteError,
    setDeleteError,
    confirmDelete,
    setConfirmDelete,
    deleteGithubRepoOptIn,
    setDeleteGithubRepoOptIn,
    deleteProviderResourcesOptIn,
    setDeleteProviderResourcesOptIn,
    deleteSonarProjectOptIn,
    setDeleteSonarProjectOptIn,
    confirmRepoNameInput,
    setConfirmRepoNameInput,
    disconnect,
  };
}
