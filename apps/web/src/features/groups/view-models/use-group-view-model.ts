'use client';

import { useApiResource } from './use-hierarchy-resource';

import { groupsRepository } from '../data/groups-repository';
import type { GroupSummary } from '../model/groups-types';

export interface GroupViewModel {
  group: GroupSummary | null;
  status: ReturnType<typeof useApiResource<GroupSummary>>['state'];
  reload: () => void;
}

export function useGroupViewModel(groupId: string): GroupViewModel {
  const { data, state, reload } = useApiResource<GroupSummary>(
    () => groupsRepository.group(groupId),
    [groupId],
  );
  return { group: data, status: state, reload };
}
