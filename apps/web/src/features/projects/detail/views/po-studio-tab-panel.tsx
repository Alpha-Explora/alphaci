'use client';

import type { ReactNode } from 'react';

import type { QaScope } from '@/features/checklists';
import { QaStudioPanel } from '@/features/checklists/studio';
import type { ProvisionedProject } from '@/features/projects';

import type { ProjectDetailTabsViewModel } from '../view-models/use-project-detail-tabs-view-model';
import { studioChecksRenderer } from './studio-repository-checks';

export function PoStudioTabPanel({
  project,
  vm,
  qaScope,
  studioToolbarSlot,
}: Readonly<{
  project: ProvisionedProject;
  vm: ProjectDetailTabsViewModel;
  dangerZone?: ReactNode;
  qaScope?: QaScope;
  studioToolbarSlot?: HTMLElement | null;
}>) {
  return (
    <QaStudioPanel
      projectId={project.id}
      appRole={vm.appRole}
      projectName={project.repoFullName}
      qaScope={qaScope}
      toolbarSlot={studioToolbarSlot}
      mobileBuildsEnabled={vm.mobileBuildsEnabled}
      renderRepositoryChecks={studioChecksRenderer(project.id, vm)}
      studio="po"
    />
  );
}
