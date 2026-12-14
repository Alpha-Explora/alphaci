'use client';

import type { ReactNode } from 'react';

import {
  checklistsTabShowsMyItems,
  REPOSITORY_SCOPE,
  type QaScope,
} from '@/features/checklists';
import { ProjectChecklistsPanel } from '@/features/checklists/project';
import { ProjectQaWorkspace } from '@/features/checklists/requirements';
import { MyQaItemsCard } from '@/features/checklists/returned';
import type { ProvisionedProject } from '@/features/projects';
import { checklistsTabCarriesProjectQa } from '../model/project-detail-tab-rules';
import type { ProjectDetailTabsViewModel } from '../view-models/use-project-detail-tabs-view-model';

export function ChecklistsTabPanel({
  project,
  vm,
  qaScope = REPOSITORY_SCOPE,
}: Readonly<{
  project: ProvisionedProject;
  vm: ProjectDetailTabsViewModel;
  dangerZone?: ReactNode;
  qaScope?: QaScope;
}>) {
  if (
    qaScope.kind === 'project' &&
    checklistsTabCarriesProjectQa(qaScope.kind)
  ) {
    return (
      <div
        role="tabpanel"
        id="project-detail-panel-checklists"
        aria-labelledby="project-detail-tab-checklists"
        className="qa-project-panel"
      >
        <ProjectQaWorkspace
          deliveryProjectId={qaScope.deliveryProjectId}
          projectName={qaScope.projectName}
          appRole={vm.appRole}
          enabled={vm.qaChecklistsEnabled}
          onOpenHistory={
            vm.visibleTabs.includes('history')
              ? () => vm.setTab('history')
              : undefined
          }
        />
      </div>
    );
  }
  return (
    <ProjectChecklistsPanel
      projectId={project.id}
      workspaceId={project.workspaceId ?? null}
      qaScope={qaScope}
      myItems={
        <MyQaItemsCard
          appRole={vm.appRole}
          enabled={vm.qaChecklistsEnabled && Boolean(vm.appRole)}
          projectId={project.id}
          qaScope={qaScope}
          projectListElsewhere={!checklistsTabShowsMyItems(qaScope)}
        />
      }
    />
  );
}
