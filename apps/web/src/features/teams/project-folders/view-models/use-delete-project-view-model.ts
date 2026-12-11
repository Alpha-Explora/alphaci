'use client';

import { useState } from 'react';

import { projectFoldersRepository } from '../data/project-folders-repository';
import {
  deleteConfirmMatches,
  deleteErrorMessage,
  deleteNoticeText,
  deletePartialFailure,
  isDeleteConflict,
} from '../model/project-folder-rules';
import type { ProjectFolder } from '../model/project-folder-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type DeleteProjectStatus = 'idle' | 'saving' | 'error';

export interface DeleteProjectViewModel {
  status: DeleteProjectStatus;
  error: string | null;
  folder: ProjectFolder | null;
  confirmName: string;
  deleteGithubRepos: boolean;
  deleteProviderResources: boolean;
  deleteSonarProjects: boolean;
  notice: string | null;
  canSubmit: boolean;
  openFor: (folder: ProjectFolder) => void;
  close: () => void;
  setConfirmName: (value: string) => void;
  setDeleteGithubRepos: (value: boolean) => void;
  setDeleteProviderResources: (value: boolean) => void;
  setDeleteSonarProjects: (value: boolean) => void;
  submit: () => Promise<void>;
  dismissNotice: () => void;
}

export function useDeleteProjectViewModel(options: {
  onDeleted: () => void;
  onChanged: () => void;
}): DeleteProjectViewModel {
  const { onDeleted, onChanged } = options;
  const [folder, setFolder] = useState<ProjectFolder | null>(null);
  const [status, setStatus] = useState<DeleteProjectStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [confirmName, setConfirmName] = useState('');
  const [deleteGithubRepos, setDeleteGithubRepos] = useState(false);
  const [deleteProviderResources, setDeleteProviderResources] = useState(false);
  const [deleteSonarProjects, setDeleteSonarProjects] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const requests = useLatestRequestSequence();

  async function submit() {
    if (
      !folder ||
      status === 'saving' ||
      !deleteConfirmMatches(confirmName, folder.name)
    )
      return;
    const lease = requests.begin();
    setStatus('saving');
    setError(null);
    try {
      const outcome = await projectFoldersRepository.deleteProject(
        folder.deliveryProjectId,
        {
          confirmName,
          deleteGithubRepos,
          deleteProviderResources,
          deleteSonarProjects,
        },
      );
      if (!lease.isCurrent()) return;
      setStatus('idle');
      setFolder(null);
      setNotice(deleteNoticeText(outcome));
      onDeleted();
      onChanged();
    } catch (cause) {
      if (!lease.isCurrent()) return;
      setStatus('error');
      if (isDeleteConflict(cause)) {
        setError(deletePartialFailure(cause).message);
        onChanged();
      } else {
        setError(deleteErrorMessage(cause));
      }
    }
  }

  return {
    status,
    error,
    folder,
    confirmName,
    deleteGithubRepos,
    deleteProviderResources,
    deleteSonarProjects,
    notice,
    canSubmit:
      folder !== null && deleteConfirmMatches(confirmName, folder.name),
    openFor: (next) => {
      setFolder(next);
      setConfirmName('');
      setDeleteGithubRepos(false);
      setDeleteProviderResources(false);
      setDeleteSonarProjects(false);
      setError(null);
      setStatus('idle');
    },
    close: () => {
      if (status !== 'saving') setFolder(null);
    },
    setConfirmName,
    setDeleteGithubRepos,
    setDeleteProviderResources,
    setDeleteSonarProjects,
    submit,
    dismissNotice: () => setNotice(null),
  };
}
