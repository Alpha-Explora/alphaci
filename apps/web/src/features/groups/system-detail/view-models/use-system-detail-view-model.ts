'use client';

import { useState } from 'react';

import { useApiResource } from '@/features/groups';
import { useAuthSession } from '@/features/auth/session';

import { groupsRepository } from '../../data/groups-repository';
import { canCreateProjectFolder } from '../../model/creation-role-rules';
import { isGroupManagerRole } from '../../model/groups-rules';
import type {
  DeliveryProject,
  GroupSummary,
  HierarchySystem,
} from '../../model/groups-types';

export interface SystemDetailViewModel {
  group: GroupSummary | null;
  system: HierarchySystem | null;
  status: ReturnType<typeof useApiResource<HierarchySystem>>['state'];
  reload: () => void;
  deliveryProjects: DeliveryProject[];
  deliveryProjectsStatus: ReturnType<
    typeof useApiResource<DeliveryProject[]>
  >['state'];
  reloadDeliveryProjects: () => void;
  canManage: boolean;
  dialogOpen: boolean;
  setDialogOpen: (open: boolean) => void;
  prependDeliveryProject: (project: DeliveryProject) => void;
}

export function useSystemDetailViewModel(
  groupId: string,
  systemId: string,
): SystemDetailViewModel {
  const [dialogOpen, setDialogOpen] = useState(false);
  const { session } = useAuthSession();

  const groupResource = useApiResource<GroupSummary>(
    () => groupsRepository.group(groupId),
    [groupId],
  );
  const systemResource = useApiResource<HierarchySystem>(
    () => groupsRepository.system(systemId),
    [systemId],
  );
  const projectsResource = useApiResource<DeliveryProject[]>(
    () => groupsRepository.systemDeliveryProjects(systemId),
    [systemId],
    { emptyWhen: (projects) => projects.length === 0 },
  );

  return {
    group: groupResource.data,
    system: systemResource.data,
    status: systemResource.state,
    reload: systemResource.reload,
    deliveryProjects: projectsResource.data ?? [],
    deliveryProjectsStatus: projectsResource.state,
    reloadDeliveryProjects: projectsResource.reload,
    canManage:
      isGroupManagerRole(groupResource.data?.role) &&
      canCreateProjectFolder(session?.appRole),
    dialogOpen,
    setDialogOpen,
    prependDeliveryProject: (project) =>
      projectsResource.setData((current) => [project, ...(current ?? [])]),
  };
}
