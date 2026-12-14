'use client';

import { REPOSITORY_SCOPE, type QaScope } from '@/features/checklists';
import { IterationHistoryPanel } from '@/features/checklists/history';
import type { ProvisionedProject } from '@/features/projects';
import type { ProjectDetailTabsViewModel } from '../view-models/use-project-detail-tabs-view-model';

export function HistoryTabPanel({
  vm,
  qaScope = REPOSITORY_SCOPE,
}: Readonly<{
  project: ProvisionedProject;
  vm: ProjectDetailTabsViewModel;
  qaScope?: QaScope;
}>) {
  return (
    <div
      role="tabpanel"
      id="project-detail-panel-history"
      aria-labelledby="project-detail-tab-history"
      className="qa-project-panel"
    >
      {qaScope.kind === 'project' ? (
        <IterationHistoryPanel
          deliveryProjectId={qaScope.deliveryProjectId}
          projectName={qaScope.projectName}
          enabled={vm.qaChecklistsEnabled}
          appRole={vm.appRole}
        />
      ) : (
        <div className="qa-panel-state">
          <h3 className="qa-panel-state__title">No versions here</h3>
          <p className="qa-panel-state__text">
            {qaScope.kind === 'pending'
              ? 'Reading which Project this repository belongs to…'
              : 'Versions belong to a Project. This repository is not filed under one, so it has no release history.'}
          </p>
        </div>
      )}
    </div>
  );
}
