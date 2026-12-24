'use client';

import type { ReactNode } from 'react';

import { REPOSITORY_SCOPE, type QaScope } from '@/features/checklists';
import { ProjectBoardPanel } from '@/features/checklists/board';
import { LoadingRows } from '@/features/groups/workspace';

import type { ProjectDetailTabsViewModel } from '../view-models/use-project-detail-tabs-view-model';

function BoardForScope({
  scope,
  vm,
}: Readonly<{ scope: QaScope; vm: ProjectDetailTabsViewModel }>) {
  if (scope.kind === 'pending') return <LoadingRows rows={3} />;
  if (scope.kind === 'project')
    return (
      <ProjectBoardPanel
        key={scope.deliveryProjectId}
        deliveryProjectId={scope.deliveryProjectId}
        appRole={vm.appRole}
        onOpenHistory={
          vm.visibleTabs.includes('history')
            ? () => vm.setTab('history')
            : undefined
        }
      />
    );
  return (
    <div className="hier-state">
      <h3 className="hier-state-title">No board yet</h3>
      <p className="hier-state-text">
        A board belongs to a Project, and this repository is not in one.
      </p>
    </div>
  );
}

export function BoardTabPanel({
  vm,
  qaScope = REPOSITORY_SCOPE,
}: Readonly<{
  vm: ProjectDetailTabsViewModel;
  dangerZone?: ReactNode;
  qaScope?: QaScope;
}>) {
  return (
    <div
      role="tabpanel"
      id="project-detail-panel-board"
      aria-labelledby="project-detail-tab-board"
    >
      <BoardForScope scope={qaScope} vm={vm} />
    </div>
  );
}
