'use client';

import { useState } from 'react';

import { useApiResource } from '@/features/groups';
import { useAuthSession } from '@/features/auth/session';
import { useCapabilities } from '@/features/capabilities/current';

import { groupsRepository } from '../../data/groups-repository';
import { isGroupManagerRole } from '../../model/groups-rules';
import { canWriteRepositoryConfiguration } from '../../model/role-gate-rules';
import type {
  GroupSummary,
  HierarchyRepository,
} from '../../model/groups-types';

export type RepoTab = 'access' | 'configuration';

export interface RepositoryDetailViewModel {
  group: GroupSummary | null;
  repository: HierarchyRepository | null;
  status: ReturnType<typeof useApiResource<HierarchyRepository>>['state'];
  reload: () => void;
  canManage: boolean;
  canWriteConfiguration: boolean;
  tab: RepoTab;
  setTab: (tab: RepoTab) => void;
  githubSyncLive: boolean;
}

export function useRepositoryDetailViewModel(
  groupId: string,
  repositoryId: string,
): RepositoryDetailViewModel {
  const groupResource = useApiResource<GroupSummary>(
    () => groupsRepository.group(groupId),
    [groupId],
  );
  const repoResource = useApiResource<HierarchyRepository>(
    () => groupsRepository.repository(repositoryId),
    [repositoryId],
  );
  const { hierarchyGithubSyncMode } = useCapabilities();
  const { session } = useAuthSession();
  const [tab, setTab] = useState<RepoTab>('access');

  const canManage = isGroupManagerRole(groupResource.data?.role);

  return {
    group: groupResource.data,
    repository: repoResource.data,
    status: repoResource.state,
    reload: repoResource.reload,
    canManage,
    canWriteConfiguration: canWriteRepositoryConfiguration(session?.appRole),
    tab: canManage ? tab : 'configuration',
    setTab,
    githubSyncLive: hierarchyGithubSyncMode === 'live',
  };
}
