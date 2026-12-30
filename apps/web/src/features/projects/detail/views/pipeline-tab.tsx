'use client';

import './pipeline-tab.css';

import type { ProvisionedProject } from '@/features/projects';
import { isMobileTemplate } from '@/features/projects/mobile-builds';
import type { ProjectDetailTabsViewModel } from '../view-models/use-project-detail-tabs-view-model';
import { RunsTab } from './runs-tab';
import { WorkflowTab } from './workflow-tab';

function PipelineNotSetUp() {
  return (
    <div
      role="tabpanel"
      id="project-detail-panel-pipeline"
      aria-labelledby="project-detail-tab-pipeline"
      className="pipeline-tab"
    >
      <h2 className="pipeline-tab__name">Pipeline not set up</h2>
      <p className="pipeline-tab__empty">
        AlphaCI has not added its workflows to this repository yet. The Board,
        code and commits work without them.
      </p>
    </div>
  );
}

export function PipelineTab({
  project,
  vm,
  dangerZone,
}: Readonly<{
  project: ProvisionedProject;
  vm: ProjectDetailTabsViewModel;
  dangerZone?: React.ReactNode;
}>) {
  if (project.status === 'connected') return <PipelineNotSetUp />;
  const configurable =
    vm.pipelineConfigurationAvailable && !isMobileTemplate(project.templateId);
  return (
    <div
      role="tabpanel"
      id="project-detail-panel-pipeline"
      aria-labelledby="project-detail-tab-pipeline"
      className="pipeline-tab"
    >
      {configurable && (
        <div
          className="pipeline-tab__views"
          role="group"
          aria-label="Pipeline view"
        >
          <button
            type="button"
            aria-pressed={vm.pipelineView === 'runs'}
            onClick={() => vm.setPipelineView('runs')}
          >
            Runs
          </button>
          <button
            type="button"
            aria-pressed={vm.pipelineView === 'configuration'}
            onClick={() => vm.setPipelineView('configuration')}
          >
            Configuration
          </button>
        </div>
      )}
      {configurable && vm.pipelineView === 'configuration' ? (
        <>
          <div className="pipeline-tab__head">
            <h2 className="pipeline-tab__name">Workflows</h2>
          </div>
          <WorkflowTab project={project} vm={vm} dangerZone={dangerZone} />
        </>
      ) : (
        <RunsTab project={project} vm={vm} />
      )}
    </div>
  );
}
