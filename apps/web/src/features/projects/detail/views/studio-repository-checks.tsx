'use client';

import './workspace/pipeline-runs.css';
import './workspace/pipeline-visual-checks.css';
import './studio-repository-checks.css';

import Link from 'next/link';

import type {
  RenderRepositoryChecks,
  RepositoryRef,
} from '@/features/checklists/studio';

import {
  browserTestsCardState,
  visualCaptureOn,
  visualOffNotice,
} from '../model/browser-test-rules';
import type { WorkflowUpdateAccess } from '../model/project-detail-tab-rules';
import {
  studioVisualSummary,
  visualNeedsReview,
} from '../model/visual-check-rules';
import {
  useBrowserTestsViewModel,
  type BrowserTestsViewModel,
} from '../view-models/use-browser-tests-view-model';
import type { ProjectDetailTabsViewModel } from '../view-models/use-project-detail-tabs-view-model';
import { useStudioVisualSummaryViewModel } from '../view-models/use-studio-visual-summary-view-model';
import { BrowserTestsCard } from './workspace/pipeline-browser-tests-card';

const STUDIO_BRANCH = 'uat';

export const REVIEW_VISUAL_LABEL = 'Review in Pipeline';

export const VISUAL_REVIEW_ELSEWHERE =
  'Developers and admins review visual changes in Pipeline.';

function ReviewLink({
  repository,
  isCurrent,
  onOpenRuns,
}: Readonly<{
  repository: RepositoryRef;
  isCurrent: boolean;
  onOpenRuns: () => void;
}>) {
  if (isCurrent) {
    return (
      <button
        type="button"
        className="pipe-link studio-checks__link"
        onClick={onOpenRuns}
      >
        {REVIEW_VISUAL_LABEL}
      </button>
    );
  }
  return (
    <Link
      className="pipe-link studio-checks__link"
      href={`/projects/${encodeURIComponent(repository.projectId)}#pipeline`}
    >
      {REVIEW_VISUAL_LABEL}
    </Link>
  );
}

function VisualLine({
  repository,
  isCurrent,
  canOpenRuns,
  onOpenRuns,
  browserTests,
}: Readonly<{
  repository: RepositoryRef;
  isCurrent: boolean;
  canOpenRuns: boolean;
  onOpenRuns: () => void;
  browserTests: BrowserTestsViewModel;
}>) {
  const visual = useStudioVisualSummaryViewModel({
    projectId: repository.projectId,
    branch: STUDIO_BRANCH,
  });
  if (visual.status !== 'ready' || browserTests.status === 'loading')
    return null;
  const review = visualNeedsReview(visual.checks);
  const captureOn = visualCaptureOn(browserTests.visual, STUDIO_BRANCH);
  return (
    <p
      className="studio-checks__visual"
      data-review={review ? 'true' : 'false'}
    >
      <span className="studio-checks__summary">
        {studioVisualSummary(visual.checks, STUDIO_BRANCH, captureOn)}
      </span>
      {canOpenRuns ? (
        <ReviewLink
          repository={repository}
          isCurrent={isCurrent}
          onOpenRuns={onOpenRuns}
        />
      ) : null}
      {!canOpenRuns && review ? (
        <span className="studio-checks__note">{VISUAL_REVIEW_ELSEWHERE}</span>
      ) : null}
    </p>
  );
}

function BrowserTests({
  view,
  onOpenPullRequest,
  workflowAccess,
  onOpenWorkflow,
  workflowHref,
}: Readonly<{
  view: BrowserTestsViewModel;
  onOpenPullRequest?: (pullRequestNumber: number) => void;
  workflowAccess: WorkflowUpdateAccess;
  onOpenWorkflow?: () => void;
  workflowHref?: string;
}>) {
  const state = browserTestsCardState(
    view.status === 'ready' ? view.browserTests : null,
  );
  if (state !== 'missing' && !view.added && !visualOffNotice(view.visual))
    return null;
  return (
    <BrowserTestsCard
      view={view}
      onOpenPullRequest={onOpenPullRequest}
      workflowAccess={workflowAccess}
      onOpenWorkflow={onOpenWorkflow}
      workflowHref={workflowHref}
    />
  );
}

export function StudioRepositoryChecks({
  repository,
  isCurrent,
  canOpenRuns,
  onOpenRuns,
  onOpenPullRequest,
  workflowAccess = 'unavailable',
  onOpenWorkflow,
}: Readonly<{
  repository: RepositoryRef;
  isCurrent: boolean;
  canOpenRuns: boolean;
  onOpenRuns: () => void;
  onOpenPullRequest?: (pullRequestNumber: number) => void;
  workflowAccess?: WorkflowUpdateAccess;
  onOpenWorkflow?: () => void;
}>) {
  const browserTests = useBrowserTestsViewModel({
    projectId: repository.projectId,
  });
  return (
    <div className="studio-checks">
      <VisualLine
        repository={repository}
        isCurrent={isCurrent}
        canOpenRuns={canOpenRuns}
        onOpenRuns={onOpenRuns}
        browserTests={browserTests}
      />
      <BrowserTests
        view={browserTests}
        onOpenPullRequest={isCurrent ? onOpenPullRequest : undefined}
        workflowAccess={workflowAccess}
        onOpenWorkflow={isCurrent ? onOpenWorkflow : undefined}
        workflowHref={
          isCurrent
            ? undefined
            : `/projects/${encodeURIComponent(repository.projectId)}#workflow`
        }
      />
    </div>
  );
}

export function studioChecksRenderer(
  currentProjectId: string,
  vm: Pick<
    ProjectDetailTabsViewModel,
    'visibleTabs' | 'openPipeline' | 'openPullRequest' | 'workflowUpdateAccess'
  >,
): RenderRepositoryChecks {
  const canOpenRuns = vm.visibleTabs.includes('pipeline');
  const onOpenPullRequest = vm.visibleTabs.includes('pulls')
    ? vm.openPullRequest
    : undefined;
  const onOpenWorkflow = () => vm.openPipeline('configuration');
  return function renderChecks(repository) {
    return (
      <StudioRepositoryChecks
        repository={repository}
        isCurrent={repository.projectId === currentProjectId}
        canOpenRuns={canOpenRuns}
        onOpenRuns={() => vm.openPipeline('runs')}
        onOpenPullRequest={onOpenPullRequest}
        workflowAccess={vm.workflowUpdateAccess}
        onOpenWorkflow={onOpenWorkflow}
      />
    );
  };
}
