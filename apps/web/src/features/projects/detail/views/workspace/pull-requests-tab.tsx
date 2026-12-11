'use client';

import { useEffect, useRef } from 'react';

import type { AppRole } from '@/shared/api/contracts';
import {
  type PullRequestFile,
  type PullRequestSummary,
} from '@/features/projects';

import { canOpenPoStudio } from '../../model/project-detail-tab-rules';
import { CreatePullRequestView } from './create-pull-request-view';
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

/**
 * Pull requests for this project: what is in flight, what each one changes,
 * and opening a new one between any two branches.
 *
 * ALPHACI is where the team works, so proposing, reading and merging a change
 * all happen here. The pull requests are still stored on GitHub — branch
 * protection only counts reviews and merges GitHub knows about — but nobody
 * goes there to read or decide one: every check, error and merge is here.
 */
export function PullRequestsTab({
  projectId,
  appRole,
  viewerLogin,
  onOpenPoStudio,
  initialFocusNumber,
}: {
  projectId: string;
  /** The viewer's app role, for the Phase 1 create/merge gates. */
  appRole?: AppRole;
  /** The viewer's GitHub login, for the compose presets' "own branch". */
  viewerLogin?: string | null;
  /** Opens the PO Studio tab, for the "merge into main" notice's link. */
  onOpenPoStudio?: () => void;
  /**
   * Arriving from a commit on the Code tab: open this pull request expanded.
   * The list starts on "All", since the pull request behind a commit is
   * usually merged already.
   */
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
  /** Open expanded and scrolled into view, e.g. arriving from compose. */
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

  // A focused row starts expanded: bring it into view.
  useEffect(() => {
    if (focused) rowRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [focused]);

  // Merged is a distinct state from closed, and conflating them loses the only
  // thing anyone wants to know about a finished pull request.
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

/** A pull request's changed files, or why they are not shown. */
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

/**
 * The decision surface for one pull request, inside the product.
 *
 * This replaced a link reading "Review and merge on GitHub", which was an
 * admission that the product tracked the pull request and then handed the
 * actual decision somewhere else. The two things the decision turns on are
 * here, in reading order: what the checks say — every failure with its own
 * error and log — then one Merge block saying whether the merge is allowed
 * and doing it.
 */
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

/**
 * Whether GitHub will allow the merge, said in words — see explainMergeState
 * for what each of GitHub's states means to the person deciding.
 */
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

  return <p className={`ws-mergestate ws-mergestate--${tone}`}>{message}</p>;
}

/**
 * A conflicting pull request: where the conflict can be (files changed on
 * both sides since the branches diverged) and how to clear it.
 */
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

/**
 * Whether, and what, to show in place of the merge action — the Phase 1
 * security gate (`workspaceMergeGate`, mirroring the backend's
 * `MAIN_MERGE_VIA_QA_STUDIO` and `PR_ROLE_FORBIDDEN` 403s).
 *
 * QA gets nothing here at all: it never merges through the workspace, and
 * saying so on every open pull request would be noise, not help. Every other
 * role merging into `main` gets the explanatory notice instead of a button
 * that would only 403 — with a link into QA Studio for the roles that can
 * actually open it.
 */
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
  if (gate.allowed) return <MergeButton pr={pr} review={review} />;
  if (gate.reason === 'qa-role') return null;
  if (gate.reason === 'route-restricted') {
    return (
      <p className="ws-hint" role="status">
        Developers merge feature → dev and dev → uat pull requests. Ask a Team
        lead to merge this one.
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

/**
 * The merge action: how to merge, and doing it.
 *
 * Disabled only when GitHub has already said no (`mergeable === false`) or
 * the pull request is a draft. Every other case is left to GitHub, whose
 * refusal is shown verbatim below — a repository that disallows squash says
 * so in its own words.
 */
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

/**
 * GitHub's own sentence about the last attempt.
 *
 * A refusal is not an error here — "At least 1 approving review is required by
 * reviewers with write access" is the answer, and repeating it verbatim is the
 * whole reason for merging in the product rather than on GitHub.
 */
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
