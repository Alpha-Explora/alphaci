'use client';

import { useEffect, useRef } from 'react';

import type { AppRole } from '@/shared/api/contracts';
import {
  type PullRequestFile,
  type PullRequestSummary,
} from '@/features/projects';

import { canOpenPoStudio } from '../../model/project-detail-tab-rules';
import { CreatePullRequestView } from './create-pull-request-view';
import { ApprovalHold, DevLeadReview } from './dev-lead-review';
import { DiffView } from './diff-view';
import { PullRequestChecks } from './pull-request-checks';
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceLoading,
} from './workspace-states';
import {
  usePullRequestFilesViewModel,
  usePullRequestsViewModel,
  type PullRequestStateFilter,
} from '../../view-models/use-pull-requests-view-model';
import {
  usePullRequestReviewViewModel,
  type PullRequestDetail,
  type MergeMethod,
  type PullRequestDetailResponse,
  type PullRequestReviewViewModel,
} from '../../view-models/use-pull-request-review-view-model';
import {
  explainMergeState,
  mergeButtonLabel,
  workspaceMergeGate,
} from '../../model/pull-request-merge-rules';

const FILTERS: ReadonlyArray<{ id: PullRequestStateFilter; label: string }> = [
  { id: 'open', label: 'Open' },
  { id: 'closed', label: 'Closed' },
  { id: 'all', label: 'All' },
];

export function PullRequestsTab({
  projectId,
  appRole,
  viewerLogin,
  onOpenPoStudio,
  initialFocusNumber,
}: {
  projectId: string;
  appRole?: AppRole;
  viewerLogin?: string | null;
  onOpenPoStudio?: () => void;
  initialFocusNumber?: number | null;
}) {
  const vm = usePullRequestsViewModel({ projectId, initialFocusNumber });

  if (vm.composing) {
    return (
      <div className="ws-panel">
        <CreatePullRequestView
          projectId={projectId}
          appRole={appRole}
          viewerLogin={viewerLogin}
          onCancel={vm.cancelComposing}
          onCreated={vm.handleCreated}
          onViewExisting={vm.handleViewExisting}
        />
      </div>
    );
  }

  return (
    <div className="ws-panel">
      {vm.notice && (
        <p
          className="ws-compose__banner ws-compose__banner--ready"
          role="status"
        >
          {vm.notice}
        </p>
      )}
      <div className="ws-toolbar ws-toolbar--between ws-pr-toolbar">
        <label className="ws-pr-filter">
          <span>State</span>
          <select
            className="ws-select"
            aria-label="Pull request state"
            value={vm.filter}
            onChange={(event) =>
              vm.changeFilter(event.target.value as PullRequestStateFilter)
            }
          >
            {FILTERS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="ws-toolbar__end">
          {appRole !== 'qa' && (
            <button
              type="button"
              className="primary-button"
              onClick={vm.startComposing}
            >
              New pull request
            </button>
          )}
        </div>
      </div>

      {vm.status === 'loading' ? (
        <WorkspaceLoading rows={4} />
      ) : vm.error ? (
        <WorkspaceError message={vm.error} onRetry={vm.retry} />
      ) : vm.items.length === 0 ? (
        <WorkspaceEmpty
          title="Nothing in flight"
          message={
            vm.filter === 'open'
              ? 'There are no open pull requests on this repository.'
              : 'No pull requests match this filter.'
          }
        />
      ) : (
        <ul className="ws-prs">
          {vm.items.map((pr) => (
            <PullRequestRow
              key={pr.number}
              projectId={projectId}
              pr={pr}
              focused={pr.number === vm.focusNumber}
              onMerged={vm.handleMerged}
              appRole={appRole}
              onOpenPoStudio={onOpenPoStudio}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function PullRequestRow({
  projectId,
  pr,
  focused = false,
  onMerged,
  appRole,
  onOpenPoStudio,
}: {
  projectId: string;
  pr: PullRequestSummary;
  onMerged: (pullNumber: number) => void;
  focused?: boolean;
  appRole?: AppRole;
  onOpenPoStudio?: () => void;
}) {
  const files = usePullRequestFilesViewModel({
    projectId,
    pullNumber: pr.number,
    focused,
  });
  const rowRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (focused) rowRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [focused]);

  const stateLabel = pr.merged ? 'merged' : pr.state;

  return (
    <li className="ws-pr" ref={rowRef}>
      <button
        type="button"
        className="ws-pr__head"
        aria-expanded={files.open}
        onClick={files.toggle}
      >
        <span className="ws-pr__caret" aria-hidden="true">
          {files.open ? '▾' : '▸'}
        </span>
        <span className={`ws-pill ws-pill--${stateLabel}`}>
          {pr.draft ? 'draft' : stateLabel}
        </span>
        <span className="ws-pr__title">
          <strong>#{pr.number}</strong> {pr.title}
        </span>
        <span className="ws-pr__meta">
          {pr.headRef} → {pr.baseRef}
          {pr.author ? ` · ${pr.author}` : ''}
        </span>
      </button>

      {files.open && (
        <div className="ws-pr__body">
          <PullRequestReview
            projectId={projectId}
            pr={pr}
            onMerged={onMerged}
            appRole={appRole}
            onOpenPoStudio={onOpenPoStudio}
          />
          <PullRequestFiles
            files={files.files}
            loading={files.loading}
            error={files.error}
            onRetry={files.retry}
          />
        </div>
      )}
    </li>
  );
}

function PullRequestFiles({
  files,
  loading,
  error,
  onRetry,
}: Readonly<{
  files: PullRequestFile[] | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}>) {
  if (loading) return <WorkspaceLoading rows={3} />;
  if (error) return <WorkspaceError message={error} onRetry={onRetry} />;
  if (files && files.length > 0) return <DiffView files={files} />;
  return (
    <WorkspaceEmpty
      title="No file changes"
      message="This pull request has no changed files to show."
    />
  );
}

function PullRequestReview({
  projectId,
  pr,
  onMerged,
  appRole,
  onOpenPoStudio,
}: Readonly<{
  projectId: string;
  pr: PullRequestSummary;
  onMerged: (pullNumber: number) => void;
  appRole?: AppRole;
  onOpenPoStudio?: () => void;
}>) {
  const review = usePullRequestReviewViewModel({
    projectId,
    pullNumber: pr.number,
    enabled: true,
    onMerged,
  });

  if (review.status === 'loading') {
    return <p className="ws-hint">Reading the checks…</p>;
  }

  if (review.status === 'error') {
    return (
      <WorkspaceError
        message={review.error ?? 'This pull request could not be read.'}
        onRetry={review.reload}
      />
    );
  }

  const detail = review.detail;
  if (!detail) return null;

  return (
    <div className="ws-prreview">
      <PullRequestChecks projectId={projectId} checks={detail.checks} />
      <DevLeadReview detail={detail} vm={review} />
      <section className="ws-merge" aria-label="Merge">
        <h5 className="ws-merge__title">Merge</h5>
        <MergeState detail={detail} />
        <ConflictFiles detail={detail} />
        <div className="ws-merge__actions">
          <MergeControl
            pr={detail.pullRequest}
            review={review}
            appRole={appRole}
            onOpenPoStudio={onOpenPoStudio}
          />
        </div>
        <MergeOutcome review={review} />
      </section>
    </div>
  );
}

function MergeState({
  detail,
}: Readonly<{ detail: PullRequestDetailResponse }>) {
  if (detail.pullRequest.merged) {
    return <p className="ws-hint">This pull request is merged.</p>;
  }

  const { tone, message } = explainMergeState(
    detail.pullRequest.draft ? 'draft' : detail.pullRequest.mergeableState,
    detail.viewerIsAuthor,
  );
  if (tone === 'ok' && detail.review?.canMerge === false) return null;

  return <p className={`ws-mergestate ws-mergestate--${tone}`}>{message}</p>;
}

function ConflictFiles({
  detail,
}: Readonly<{ detail: PullRequestDetailResponse }>) {
  const conflicts = detail.conflicts;
  if (!conflicts || detail.pullRequest.merged) return null;
  const { baseRef, headRef } = detail.pullRequest;
  return (
    <div className="ws-conflicts" role="note">
      <p className="ws-conflicts__title">
        {conflicts.files.length > 0
          ? `Changed on both ${headRef} and ${baseRef}`
          : 'No file was changed on both sides'}
      </p>
      {conflicts.files.length > 0 ? (
        <ul>
          {conflicts.files.map((file) => (
            <li key={file.path}>
              <code>{file.path}</code> ({file.headChanges} lines here,{' '}
              {file.baseChanges} on {baseRef})
            </li>
          ))}
        </ul>
      ) : null}
      {conflicts.truncated ? (
        <p className="ws-hint">
          GitHub listed only part of a large comparison.
        </p>
      ) : null}
      <ol>
        <li>
          Merge <code>{baseRef}</code> into <code>{headRef}</code> locally.
        </li>
        <li>Resolve the conflicts in the files above, then commit.</li>
        <li>
          Push <code>{headRef}</code>; this pull request updates by itself.
        </li>
      </ol>
    </div>
  );
}

const MERGE_METHODS: ReadonlyArray<{ id: MergeMethod; label: string }> = [
  { id: 'merge', label: 'Create a merge commit' },
  { id: 'squash', label: 'Squash and merge' },
  { id: 'rebase', label: 'Rebase and merge' },
];

function MergeControl({
  pr,
  review,
  appRole,
  onOpenPoStudio,
}: Readonly<{
  pr: PullRequestDetail;
  review: PullRequestReviewViewModel;
  appRole?: AppRole;
  onOpenPoStudio?: () => void;
}>) {
  if (pr.merged || pr.state === 'closed') return null;

  const gate = workspaceMergeGate(appRole, pr.baseRef, pr.headRef);
  if (gate.allowed) return <AllowedMerge pr={pr} review={review} />;
  if (gate.reason === 'qa-role') return null;
  if (gate.reason === 'route-restricted') {
    return (
      <p className="ws-hint" role="status">
        Ask a Product owner to merge this one.
      </p>
    );
  }

  return (
    <p className="ws-hint" role="status">
      Merges into main use the production readiness controls on Overview or in
      your Studio.
      {(canOpenPoStudio(appRole) || appRole === 'member') && onOpenPoStudio ? (
        <>
          {' '}
          <button type="button" className="ws-link" onClick={onOpenPoStudio}>
            {appRole === 'member' ? 'Go to Overview' : 'Go to PO Studio'}
          </button>
        </>
      ) : null}
    </p>
  );
}

function AllowedMerge({
  pr,
  review,
}: Readonly<{
  pr: PullRequestDetail;
  review: PullRequestReviewViewModel;
}>) {
  const approval = review.detail?.review;
  return approval && !approval.canMerge ? (
    <ApprovalHold review={approval} vm={review} />
  ) : (
    <MergeButton pr={pr} review={review} />
  );
}

function MergeButton({
  pr,
  review,
}: Readonly<{
  pr: PullRequestDetail;
  review: PullRequestReviewViewModel;
}>) {
  if (pr.merged || pr.state === 'closed') return null;

  return (
    <div className="ws-mergeaction">
      <label className="ws-mergeaction__method">
        <span className="sr-only">Merge method</span>
        <select
          className="ws-select"
          value={review.mergeMethod}
          disabled={review.merging}
          onChange={(event) =>
            review.setMergeMethod(event.target.value as MergeMethod)
          }
        >
          {MERGE_METHODS.map((method) => (
            <option key={method.id} value={method.id}>
              {method.label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="primary-button"
        disabled={review.merging || pr.mergeable === false || pr.draft}
        onClick={() => void review.merge()}
      >
        {review.merging ? 'Merging…' : mergeButtonLabel(review.mergeMethod)}
      </button>
    </div>
  );
}

function MergeOutcome({
  review,
}: Readonly<{ review: PullRequestReviewViewModel }>) {
  if (!review.mergeMessage) return null;

  return (
    <p
      className={
        review.mergeFailed
          ? 'ws-prreview__outcome ws-prreview__outcome--failed'
          : 'ws-prreview__outcome'
      }
    >
      {review.mergeMessage}
    </p>
  );
}
