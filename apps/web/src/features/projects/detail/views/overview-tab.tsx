'use client';

import type { ReactNode } from 'react';

import type { QaScope } from '@/features/checklists';
import { MyQaItemsSummary } from '@/features/checklists/returned';
import { ProductionReadinessCard } from '@/features/checklists/studio';
import { MobileBuildsPanel } from '@/features/projects/mobile-builds';
import { ProductionDeploymentPanel } from '@/features/projects/previews';
import type { ProvisionedProject } from '@/features/projects';
import {
  projectStatusLabel,
  projectStatusVariant,
} from '../../model/projects-rules';
import type { ProjectDetailTabsViewModel } from '../view-models/use-project-detail-tabs-view-model';
import { showOverviewProductionReadiness } from '../model/project-detail-tab-rules';
import { CloneCard } from './clone-card';

export function OverviewTab({
  project,
  external = false,
  vm,
  qaScope,
}: Readonly<{
  project: ProvisionedProject;
  external?: boolean;
  vm: ProjectDetailTabsViewModel;
  dangerZone?: ReactNode;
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
      <MobileBuildsPanel
        projectId={project.id}
        templateId={project.templateId}
        enabled={vm.mobileBuildsEnabled}
        appRole={vm.appRole}
        badges={(hasPipeline) => (
          <ProjectBadges
            status={
              hasPipeline && project.status === 'connected'
                ? 'provisioned'
                : project.status
            }
            external={external}
          />
        )}
        clone={
          <CloneCard
            repoFullName={project.repoFullName}
            repoUrl={project.repoUrl}
          />
        }
        onOpenPipeline={
          vm.visibleTabs.includes('pipeline')
            ? () => vm.setTab('pipeline')
            : undefined
        }
        onOpenPullRequest={
          vm.visibleTabs.includes('pulls') ? vm.openPullRequest : undefined
        }
        webOverview={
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
        }
      />
      <MyQaItemsSummary
        enabled={vm.qaChecklistsEnabled && Boolean(vm.appRole)}
        highlightRequested={vm.highlightMyQaItems}
        qaScope={qaScope}
        onOpenBoard={vm.openMyQaItems}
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
  const clone = (
    <CloneCard repoFullName={project.repoFullName} repoUrl={project.repoUrl} />
  );
  if (!enabled) return clone;
  return (
    <ProductionDeploymentPanel
      aside={clone}
      enabled
      onOpenFullLogs={onOpenFullLogs}
      onOpenPullRequest={onOpenPullRequest}
      projectId={project.id}
    />
  );
}

function ProjectBadges({
  status,
  external,
}: Readonly<{ status: string; external: boolean }>) {
  if (status === 'provisioned' && !external) return null;
  return (
    <p className="project-badges">
      {status === 'provisioned' ? null : (
        <span
          className={`project-status-badge ${projectStatusVariant(status)}`}
        >
          {projectStatusLabel(status)}
        </span>
      )}
      {external ? (
        <span className="project-status-badge external">External</span>
      ) : null}
    </p>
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
