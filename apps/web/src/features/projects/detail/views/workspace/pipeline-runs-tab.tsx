'use client';

import './pipeline-runs.css';

import { useMemo, useState } from 'react';

import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceLoading,
} from './workspace-states';
import { CommitCard } from './pipeline-commit-card';
import { CommitList, type CommitChoice } from './pipeline-commit-list';
import { distinctCommitTitles } from '../../model/pipeline-run-card-rules';
import { runsViewModeFor, type RunsViewMode } from '../../model/runs-view-mode';
import type { AppRole, WorkflowFileMetadata } from '@/shared/api/contracts';
import {
  ALL_BRANCHES,
  usePipelineRunsViewModel,
  type PipelineRunsViewModel,
} from '../../view-models/use-pipeline-runs-view-model';
import { useBrowserTestsViewModel } from '../../view-models/use-browser-tests-view-model';
import {
  visualCaptureOn,
  type BrowserTestsVisual,
} from '../../model/browser-test-rules';

const NO_FILES: WorkflowFileMetadata[] = [];

export function PipelineRunsTab({
  projectId,
  appRole,
  workflowFiles = NO_FILES,
}: {
  projectId: string;
  appRole?: AppRole;
  workflowFiles?: WorkflowFileMetadata[];
}) {
  const viewMode = runsViewModeFor(appRole);
  const runsView = usePipelineRunsViewModel({ projectId });
  const browserTests = useBrowserTestsViewModel({ projectId });

  return (
    <div className="pipeline-tab__run-view">
      <div className="pipeline-tab__head">
        <h2 className="pipeline-tab__name">Workflows</h2>
        {runsView.status === 'ready' && !runsView.isEmpty ? (
          <BranchPicker runsView={runsView} />
        ) : null}
      </div>

      <PipelineRunsBody
        projectId={projectId}
        appRole={appRole}
        viewMode={viewMode}
        runsView={runsView}
        visual={browserTests.visual}
        workflowFiles={workflowFiles}
      />
    </div>
  );
}

function BranchPicker({
  runsView,
}: Readonly<{ runsView: PipelineRunsViewModel }>) {
  return (
    <label className="ws-branchpick">
      <span className="ws-branchpick__label">Branch</span>
      <select
        className="ws-select"
        value={runsView.selectedBranch}
        onChange={(event) => runsView.selectBranch(event.target.value)}
      >
        {runsView.sections.map((section) => (
          <option key={section.branch} value={section.branch}>
            {section.branch}
            {section.commits.length > 0
              ? ` (${String(section.commits.length)})`
              : ' — no runs'}
          </option>
        ))}
        <option value={ALL_BRANCHES}>All branches</option>
      </select>
    </label>
  );
}

function PipelineRunsBody({
  projectId,
  appRole,
  viewMode,
  runsView,
  visual,
  workflowFiles,
}: {
  projectId: string;
  appRole?: AppRole;
  viewMode: RunsViewMode;
  runsView: PipelineRunsViewModel;
  visual: BrowserTestsVisual | null;
  workflowFiles: WorkflowFileMetadata[];
}) {
  if (runsView.status === 'loading') return <WorkspaceLoading rows={5} />;
  if (runsView.status === 'error') {
    return (
      <WorkspaceError
        message={runsView.error ?? 'The run list could not be read.'}
        onRetry={runsView.reload}
      />
    );
  }
  if (runsView.isEmpty) {
    return (
      <WorkspaceEmpty
        title="No runs yet"
        message="Push a commit to dev and the run will appear here."
      />
    );
  }
  return (
    <div className="ws-panel">
      {runsView.reportsUnavailable && (
        <p className="pipe-banner pipe-banner--warning" role="status">
          The stage results could not be read, so this shows what GitHub
          reported.
        </p>
      )}

      <CommitBrowser
        projectId={projectId}
        viewMode={viewMode}
        appRole={appRole}
        runsView={runsView}
        visual={visual}
        workflowFiles={workflowFiles}
      />
    </div>
  );
}

function useCommitChoice({ visibleSections }: PipelineRunsViewModel) {
  const [picked, setPicked] = useState<CommitChoice | null>(null);
  const find = (choice: CommitChoice | null) =>
    visibleSections
      .find(({ branch }) => branch === choice?.branch)
      ?.commits.find(({ commitSha }) => commitSha === choice?.commitSha);
  const newest = visibleSections.find(({ commits }) => commits.length > 0);
  const chosen = find(picked);
  const choice =
    picked && chosen
      ? picked
      : newest
        ? { branch: newest.branch, commitSha: newest.commits[0]!.commitSha }
        : null;
  return {
    choice,
    commit: find(choice),
    opened: Boolean(chosen),
    pick: setPicked,
  };
}

function CommitBrowser({
  projectId,
  viewMode,
  appRole,
  runsView,
  visual,
  workflowFiles,
}: {
  projectId: string;
  viewMode: RunsViewMode;
  appRole?: AppRole;
  runsView: PipelineRunsViewModel;
  visual: BrowserTestsVisual | null;
  workflowFiles: WorkflowFileMetadata[];
}) {
  const { visibleSections } = runsView;
  const { choice, commit, opened, pick } = useCommitChoice(runsView);
  const titles = useMemo(
    () =>
      new Map(
        visibleSections.flatMap(({ commits }) => [
          ...distinctCommitTitles(commits),
        ]),
      ),
    [visibleSections],
  );
  return (
    <div className="pipe-split" data-opened={opened || undefined}>
      <CommitList
        sections={visibleSections}
        titles={titles}
        files={workflowFiles}
        choice={choice}
        headings={runsView.selectedBranch === ALL_BRANCHES}
        onChoose={pick}
      />
      {choice && commit ? (
        <div className="pipe-split__detail">
          <button
            type="button"
            className="pipe-split__back"
            onClick={() => pick(null)}
          >
            Back to commits
          </button>
          <CommitCard
            key={`${choice.branch} ${choice.commitSha}`}
            projectId={projectId}
            branch={choice.branch}
            commit={commit}
            title={titles.get(choice.commitSha) ?? null}
            viewMode={viewMode}
            appRole={appRole}
            repoFullName={runsView.repoFullName}
            visualCaptureOn={visualCaptureOn(visual, choice.branch)}
            workflowFiles={workflowFiles}
          />
        </div>
      ) : null}
    </div>
  );
}
