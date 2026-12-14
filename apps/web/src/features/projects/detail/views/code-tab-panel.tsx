'use client';

import type { ProvisionedProject } from '@/features/projects';
import type { ProjectDetailTabsViewModel } from '../view-models/use-project-detail-tabs-view-model';
import { CodeTab } from './workspace/code-tab';

export function CodeTabPanel({
  project,
  vm,
}: Readonly<{
  project: ProvisionedProject;
  vm?: Pick<ProjectDetailTabsViewModel, 'codeCommit'>;
  dangerZone?: React.ReactNode;
}>) {
  const commit = vm?.codeCommit ?? null;
  return (
    <div
      role="tabpanel"
      id="project-detail-panel-code"
      aria-labelledby="project-detail-tab-code"
      className="ws-panel"
    >
      <CodeTab key={commit?.sha ?? ''} projectId={project.id} commit={commit} />
    </div>
  );
}
