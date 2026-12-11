'use client';

import type { AppRole } from '@/shared/api/contracts';

import { useProjectMembersViewModel } from '../view-models/use-project-members-view-model';
import {
  ProjectMembersPanel,
  type ProjectMembersLayout,
} from './project-members-panel';

export function ProjectMembersSection({
  groupId,
  deliveryProjectId,
  appRole,
  layout = 'page',
}: Readonly<{
  groupId: string;
  deliveryProjectId: string;
  appRole: AppRole | null;
  layout?: ProjectMembersLayout;
}>) {
  const vm = useProjectMembersViewModel({
    groupId,
    deliveryProjectId,
    appRole,
  });
  return <ProjectMembersPanel vm={vm} layout={layout} />;
}
