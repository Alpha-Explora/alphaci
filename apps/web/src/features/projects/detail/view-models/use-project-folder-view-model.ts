'use client';

import { useEffect, useState } from 'react';

import { projectsRepository } from '../../data/projects-repository';
import {
  manageProjectHref,
  repoSwitchPresentation,
} from '../model/project-folder-rules';
import type {
  FolderRepoRole,
  ProjectFolderStatus,
  ProjectFolderSummary,
  RepoSwitchPresentation,
} from '../model/project-folder-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface ProjectFolderViewModel extends RepoSwitchPresentation {
  status: ProjectFolderStatus;
  project: {
    deliveryProjectId: string | null;
    name: string | null;
    href: string | null;
    canAccessQa?: boolean;
    repositories: Array<{
      projectId: string | null;
      role: FolderRepoRole | null;
    }>;
  };
}

interface Loaded {
  projectId: string;
  folder: ProjectFolderSummary | null;
}

function statusOf(
  active: boolean,
  current: Loaded | null,
): ProjectFolderStatus {
  if (!active) return 'idle';
  if (!current) return 'loading';
  return current.folder ? 'ready' : 'unavailable';
}

function projectOf(
  folder: ProjectFolderSummary | null,
): ProjectFolderViewModel['project'] {
  return {
    deliveryProjectId: folder?.deliveryProjectId ?? null,
    name: folder?.name || null,
    href: manageProjectHref(folder),
    ...(folder?.canAccessQa !== undefined && {
      canAccessQa: folder.canAccessQa,
    }),
    repositories: (folder?.repositories ?? []).map((repository) => ({
      projectId: repository.projectId,
      role: repository.role,
    })),
  };
}

export function useProjectFolderViewModel(options: {
  projectId: string;
  enabled: boolean;
}): ProjectFolderViewModel {
  const { projectId, enabled } = options;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const requests = useLatestRequestSequence();
  const active = enabled && Boolean(projectId);

  useEffect(() => {
    if (!active) return;
    const lease = requests.begin();
    projectsRepository
      .folder(projectId)
      .then((folder) => {
        if (lease.isCurrent()) setLoaded({ projectId, folder });
      })
      .catch(() => {
        if (lease.isCurrent()) setLoaded({ projectId, folder: null });
      });
  }, [active, projectId, requests]);

  const current = loaded?.projectId === projectId ? loaded : null;

  return {
    status: statusOf(active, current),
    ...repoSwitchPresentation(current?.folder, projectId),
    project: projectOf(current?.folder ?? null),
  };
}
