'use client';

import type { AppRole, PullRequestReview } from '@/shared/api/contracts';

import { canOpenPoStudio } from '../../model/project-detail-tab-rules';
import { waitsForViewer } from '../../model/dev-lead-review-rules';
import {
  explainMergeState,
  mergeButtonLabel,
  workspaceMergeGate,
} from '../../model/pull-request-merge-rules';
import type {
  MergeMethod,
  PullRequestDetailResponse,
  PullRequestReviewViewModel,
} from '../../view-models/use-pull-request-review-view-model';
import { ApprovalHold } from './dev-lead-review';
import { DecisionLine } from './pull-request-glyphs';

const MERGE_METHODS: ReadonlyArray<{ id: MergeMethod; label: string }> = [
  { id: 'merge', label: 'Create a merge commit' },
  { id: 'squash', label: 'Squash into one commit' },
  { id: 'rebase', label: 'Rebase, no merge commit' },
];

interface MergeProps {
  detail: PullRequestDetailResponse;
  vm: PullRequestReviewViewModel;
  appRole?: AppRole;
  onOpenPoStudio?: () => void;
}

export function PullRequestMerge(props: Readonly<MergeProps>) {
  const { detail, vm } = props;
  return (
    <section className="pull-group" aria-label="Merge">
      <h4 className="pull-title">Merge</h4>
      <MergeState detail={detail} />
      <MergeControl {...props} />
      {vm.mergeMessage ? (
        <p
          className={
            vm.mergeFailed
              ? 'pull-outcome pull-outcome--failed'
              : 'pull-outcome'
          }
        >
          {vm.mergeMessage}
        </p>
      ) : null}
    </section>
  );
}

function heldByReview(review: PullRequestReview | null): boolean {
  return review !== null && !review.canMerge;
}

function MergeState({
  detail,
}: Readonly<{ detail: PullRequestDetailResponse }>) {
  const { pullRequest, review } = detail;
  if (pullRequest.merged)
    return <DecisionLine tone="ok" message="This pull request is merged." />;
  if (pullRequest.state === 'closed')
    return <DecisionLine tone="pending" message="Closed without merging." />;
  const { tone, message } = explainMergeState(
    pullRequest.draft ? 'draft' : pullRequest.mergeableState,
    detail.viewerIsAuthor,
  );
  if (tone === 'ok' && heldByReview(review)) return null;
  return <DecisionLine tone={tone} message={message} />;
}

function MergeControl({
  detail,
  vm,
  appRole,
  onOpenPoStudio,
}: Readonly<MergeProps>) {
  const { pullRequest, review } = detail;
  if (pullRequest.merged || pullRequest.state === 'closed') return null;

  const gate = workspaceMergeGate(
    appRole,
    pullRequest.baseRef,
    pullRequest.headRef,
  );
  if (gate.allowed) {
    return review && heldByReview(review) ? (
      <ApprovalHold review={review} vm={vm} />
    ) : (
      <MergeButton detail={detail} vm={vm} />
    );
  }
  if (gate.reason === 'qa-role') return null;
  if (gate.reason === 'route-restricted') {
    return <p className="ws-hint">Ask a Product owner to merge this one.</p>;
  }
  return <MainMergeNote appRole={appRole} onOpenPoStudio={onOpenPoStudio} />;
}

function MainMergeNote({
  appRole,
  onOpenPoStudio,
}: Readonly<Pick<MergeProps, 'appRole' | 'onOpenPoStudio'>>) {
  const canFollow = canOpenPoStudio(appRole) || appRole === 'member';
  return (
    <p className="ws-hint">
      Merges into main use the production readiness controls on Overview or in
      your Studio.
      {canFollow && onOpenPoStudio ? (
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

function MergeButton({
  detail,
  vm,
}: Readonly<Pick<MergeProps, 'detail' | 'vm'>>) {
  const { pullRequest, review } = detail;
  const quiet = review !== null && waitsForViewer(review);
  return (
    <div className="pull-actions">
      <button
        type="button"
        className={`${quiet ? 'ghost-button' : 'primary-button'} pull-button`}
        disabled={
          vm.merging || pullRequest.mergeable === false || pullRequest.draft
        }
        onClick={() => void vm.merge()}
      >
        {vm.merging ? 'Merging…' : mergeButtonLabel(vm.mergeMethod)}
      </button>
      <select
        className="pull-method"
        aria-label="Merge method"
        value={vm.mergeMethod}
        disabled={vm.merging}
        onChange={(event) =>
          vm.setMergeMethod(event.target.value as MergeMethod)
        }
      >
        {MERGE_METHODS.map((method) => (
          <option key={method.id} value={method.id}>
            {method.label}
          </option>
        ))}
      </select>
    </div>
  );
}
