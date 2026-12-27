'use client';

import { OVERRIDE_REASON_MIN_LENGTH } from '@alphaci/persona-rules';
import { useState } from 'react';

import type { PullRequestReview } from '@/shared/api/contracts';

import './dev-lead-review.css';
import { devLeadName, explainReview } from '../../model/dev-lead-review-rules';
import type {
  PullRequestDetailResponse,
  PullRequestReviewViewModel,
} from '../../view-models/use-pull-request-review-view-model';

export function DevLeadReview({
  detail,
  vm,
}: Readonly<{
  detail: PullRequestDetailResponse;
  vm: PullRequestReviewViewModel;
}>) {
  const { review, pullRequest } = detail;
  if (!review) return null;
  const { tone, message } = explainReview(review, pullRequest);
  return (
    <section className="ws-merge" aria-label="Review">
      <h5 className="ws-merge__title">Review</h5>
      <p className={`ws-mergestate ws-mergestate--${tone}`} role="status">
        {message}
      </p>
      {review.note ? (
        <blockquote className="ws-review__note">{review.note}</blockquote>
      ) : null}
      {review.canReview && !pullRequest.draft ? <ReviewForm vm={vm} /> : null}
    </section>
  );
}

function ReviewForm({ vm }: Readonly<{ vm: PullRequestReviewViewModel }>) {
  const [note, setNote] = useState('');
  return (
    <div className="ws-review__form">
      <label>
        <span className="ws-hint">Note, needed when you ask for changes</span>
        <textarea
          className="ws-review__input"
          rows={2}
          value={note}
          disabled={vm.reviewing}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <div className="ws-merge__actions">
        <button
          type="button"
          className="primary-button"
          disabled={vm.reviewing}
          onClick={() => void vm.review('approve', note)}
        >
          Approve
        </button>
        <button
          type="button"
          className="ghost-button"
          disabled={vm.reviewing || note.trim() === ''}
          onClick={() => void vm.review('request_changes', note)}
        >
          Request changes
        </button>
      </div>
      {vm.reviewError ? (
        <p
          className="ws-prreview__outcome ws-prreview__outcome--failed"
          role="alert"
        >
          {vm.reviewError}
        </p>
      ) : null}
    </div>
  );
}

export function ApprovalHold({
  review,
  vm,
}: Readonly<{
  review: PullRequestReview;
  vm: PullRequestReviewViewModel;
}>) {
  const [reason, setReason] = useState('');
  return (
    <div className="ws-review__hold">
      <p className="ws-hint" role="status">
        You can merge once {devLeadName(review)} approves.
      </p>
      {review.canOverride ? (
        <details>
          <summary className="ws-link">Merge without approval</summary>
          <label>
            <span className="ws-hint">
              Say why, in at least {OVERRIDE_REASON_MIN_LENGTH} characters. It
              goes in the Audit tab.
            </span>
            <textarea
              className="ws-review__input"
              rows={2}
              value={reason}
              disabled={vm.merging}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="ghost-button"
            disabled={
              vm.merging || reason.trim().length < OVERRIDE_REASON_MIN_LENGTH
            }
            onClick={() => void vm.merge(reason.trim())}
          >
            {vm.merging ? 'Merging…' : 'Merge without approval'}
          </button>
        </details>
      ) : null}
    </div>
  );
}
