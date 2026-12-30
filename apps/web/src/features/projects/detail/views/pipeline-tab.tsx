'use client';

import './pipeline-tab.css';

import type { ProvisionedProject } from '@/features/projects';
import {
  isMobileTemplate,
  MobileBuildsGate,
} from '@/features/projects/mobile-builds';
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

interface PipelineTabProps {
  project: ProvisionedProject;
  vm: ProjectDetailTabsViewModel;
  dangerZone?: React.ReactNode;
}

export function PipelineTab(props: Readonly<PipelineTabProps>) {
  const { project, vm } = props;
  if (project.status === 'connected') {
    return (
      <MobileBuildsGate
        projectId={project.id}
        enabled={vm.mobileBuildsEnabled}
        fallback={<PipelineNotSetUp />}
      >
        <PipelinePanel {...props} configurable={false} />
      </MobileBuildsGate>
    );
  }
  return (
    <PipelinePanel
      {...props}
      configurable={
        vm.pipelineConfigurationAvailable &&
        !isMobileTemplate(project.templateId)
      }
    />
  );
}

function PipelinePanel({
  project,
  vm,
  dangerZone,
  configurable,
}: Readonly<PipelineTabProps & { configurable: boolean }>) {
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
