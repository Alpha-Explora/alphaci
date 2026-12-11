'use client';

import type { QaScope } from '@/features/checklists';
import { MyQaItemsSummary } from '@/features/checklists/returned';
import { ProductionReadinessCard } from '@/features/checklists/studio';
import { ProductionDeploymentPanel } from '@/features/projects/previews';
import type { ProvisionedProject } from '@/features/projects';
import type { ProjectDetailTabsViewModel } from '../view-models/use-project-detail-tabs-view-model';
import { showOverviewProductionReadiness } from '../model/project-detail-tab-rules';

export function OverviewTab({
  project,
  vm,
  qaScope,
}: Readonly<{
  project: ProvisionedProject;
  vm: ProjectDetailTabsViewModel;
  dangerZone?: React.ReactNode;
  qaScope?: QaScope;
}>) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      }}
    >
      <OverviewPreviews
        enabled={vm.previewDeploymentsEnabled}
        onOpenFullLogs={
          vm.visibleTabs.includes('hosting') ? vm.openTargetLogs : undefined
        }
        onOpenPullRequest={
          vm.visibleTabs.includes('pulls') ? vm.openPullRequest : undefined
        }
        project={project}
      />
      <MyQaItemsSummary
        enabled={vm.qaChecklistsEnabled && Boolean(vm.appRole)}
        projectId={project.id}
        highlightRequested={vm.highlightMyQaItems}
        qaScope={qaScope}
        onOpenChecklists={vm.openMyQaItems}
      />
      {showOverviewProductionReadiness(vm.appRole, vm.qaChecklistsEnabled) ? (
        <ProductionReadinessCard
          enabled
          projectId={project.id}
          appRole={vm.appRole}
          qaScope={qaScope}
        />
      ) : null}
      <ErrorText message={project.failureReason} />
    </div>
  );
}

function OverviewPreviews({
  enabled,
  onOpenFullLogs,
  onOpenPullRequest,
  project,
}: Readonly<{
  enabled: boolean;
  onOpenFullLogs: ProjectDetailTabsViewModel['openTargetLogs'] | undefined;
  onOpenPullRequest: ProjectDetailTabsViewModel['openPullRequest'] | undefined;
  project: ProvisionedProject;
}>) {
  if (!enabled) return null;
  return (
    <ProductionDeploymentPanel
      enabled
      onOpenFullLogs={onOpenFullLogs}
      onOpenPullRequest={onOpenPullRequest}
      projectId={project.id}
    />
  );
}

function ErrorText({ message }: Readonly<{ message: string | null }>) {
  if (!message) return null;
  return (
    <p className="error-text" style={{ margin: 0 }}>
      {message}
    </p>
  );
}
