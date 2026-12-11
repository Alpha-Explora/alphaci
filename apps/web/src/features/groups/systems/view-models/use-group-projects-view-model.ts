'use client';

import { useApiResource } from '@/features/groups';
import { useAuthSession } from '@/features/auth/session';
import { type ProjectFoldersSnapshot } from '@/features/teams/project-folders';
import { projectFoldersRepository } from '@/features/teams/project-folders/data';
import { newProjectHref } from '@/features/workflows';

import { canCreateProjectFolder } from '../../model/creation-role-rules';

export interface GroupProjectsViewModel {
  projects: ProjectFoldersSnapshot['folders'];
  unfiled: ProjectFoldersSnapshot['unfiled'];
  status: ReturnType<typeof useApiResource<ProjectFoldersSnapshot>>['state'];
  reload: () => void;
  canManage: boolean;
  createProjectHref: string;
}

export function useGroupProjectsViewModel(
  groupId: string,
): GroupProjectsViewModel {
  const { session } = useAuthSession();
  const { data, state, reload } = useApiResource<ProjectFoldersSnapshot>(
    () => projectFoldersRepository.list(groupId),
    [groupId],
    { emptyWhen: ({ folders, unfiled }) => !folders.length && !unfiled.length },
  );

  return {
    projects: data?.folders ?? [],
    unfiled: data?.unfiled ?? [],
    status: state,
    reload,
    canManage: canCreateProjectFolder(session?.appRole),
    createProjectHref: newProjectHref(groupId),
  };
}
