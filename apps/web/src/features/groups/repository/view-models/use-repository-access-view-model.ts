'use client';

import { useState } from 'react';

import { useApiResource } from '@/features/groups';

import { groupsRepository } from '../../data/groups-repository';
import type {
  RepositoryAccessStatus,
  RepositoryAccessStatusResponse,
  RepositoryAssignment,
} from '../../model/groups-types';

export interface RepositoryAccessViewModel {
  assignments: RepositoryAssignment[];
  accessStatus: RepositoryAccessStatus[];
  status: ReturnType<typeof useApiResource<RepositoryAssignment[]>>['state'];
  reload: () => void;
  assignOpen: boolean;
  setAssignOpen: (open: boolean) => void;
  applyAssignments: (
    updater: (current: RepositoryAssignment[]) => RepositoryAssignment[],
  ) => void;
  onAssigned: (assignment: RepositoryAssignment) => void;
}

export function useRepositoryAccessViewModel(
  repositoryId: string,
  canManage: boolean,
): RepositoryAccessViewModel {
  const [assignOpen, setAssignOpen] = useState(false);

  const assignmentsResource = useApiResource<RepositoryAssignment[]>(
    () => groupsRepository.repositoryAssignments(repositoryId),
    [repositoryId],
    { enabled: canManage },
  );
  const accessResource = useApiResource<RepositoryAccessStatusResponse>(
    () => groupsRepository.repositoryAccessStatus(repositoryId),
    [repositoryId],
    { enabled: canManage },
  );

  const status =
    assignmentsResource.state === 'loading' ||
    accessResource.state === 'loading'
      ? 'loading'
      : assignmentsResource.state;

  return {
    assignments: assignmentsResource.data ?? [],
    accessStatus: accessResource.data?.items ?? [],
    status,
    reload: assignmentsResource.reload,
    assignOpen,
    setAssignOpen,
    applyAssignments: (updater) =>
      assignmentsResource.setData((current) => updater(current ?? [])),
    onAssigned: (assignment) => {
      assignmentsResource.setData((current) => [
        assignment,
        ...(current ?? []).filter((item) => item.id !== assignment.id),
      ]);
      accessResource.reload();
    },
  };
}
