'use client';

import { OVERRIDE_REASON_MIN_LENGTH } from '@alphaci/persona-rules';
import { useState } from 'react';

import type { PullRequestReview } from '@/shared/api/contracts';

import {
  devLeadName,
  explainReview,
  waitsForViewer,
} from '../../model/dev-lead-review-rules';
import type {
  PullRequestDetailResponse,
  PullRequestReviewViewModel,
} from '../../view-models/use-pull-request-review-view-model';
import { DecisionLine } from './pull-request-glyphs';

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
    <section className="pull-group" aria-label="Review">
      <h4 className="pull-title">Review</h4>
      <DecisionLine tone={tone} message={message} />
      {review.note ? <p className="pull-note">{review.note}</p> : null}
      {review.canReview && !pullRequest.draft ? (
        <ReviewActions review={review} vm={vm} />
      ) : null}
    </section>
  );
}

function ReviewActions({
  review,
  vm,
}: Readonly<{ review: PullRequestReview; vm: PullRequestReviewViewModel }>) {
  const [writing, setWriting] = useState(false);
  return (
    <>
      {writing ? (
        <ChangesForm vm={vm} onClose={() => setWriting(false)} />
      ) : (
        <div className="pull-actions">
          {waitsForViewer(review) ? (
            <button
              type="button"
              className="primary-button pull-button"
              disabled={vm.reviewing}
              onClick={() => void vm.review('approve', '')}
            >
              Approve
            </button>
          ) : null}
          <button
            type="button"
            className="ghost-button pull-button"
            disabled={vm.reviewing}
            onClick={() => setWriting(true)}
          >
            Request changes
          </button>
        </div>
      )}
      {vm.reviewError ? (
        <p className="pull-outcome pull-outcome--failed" role="alert">
          {vm.reviewError}
        </p>
      ) : null}
    </>
  );
}

function ChangesForm({
  vm,
  onClose,
}: Readonly<{ vm: PullRequestReviewViewModel; onClose: () => void }>) {
  const [note, setNote] = useState('');
  return (
    <form
      className="pull-form"
      onSubmit={(event) => {
        event.preventDefault();
        void vm.review('request_changes', note).then((sent) => {
          if (sent) onClose();
        });
      }}
    >
      <label>
        <span>What should change?</span>
        <textarea
          autoFocus
          rows={4}
          value={note}
          disabled={vm.reviewing}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <div className="pull-actions">
        <button
          type="submit"
          className="primary-button pull-button"
          disabled={vm.reviewing || note.trim() === ''}
        >
          Send
        </button>
        <button
          type="button"
          className="ghost-button pull-button"
          disabled={vm.reviewing}
          onClick={onClose}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function ApprovalHold({
  review,
  vm,
}: Readonly<{
  review: PullRequestReview;
  vm: PullRequestReviewViewModel;
}>) {
  const [writing, setWriting] = useState(false);
  return (
    <>
      <p className="ws-hint">
        You can merge once {devLeadName(review)} approves.
      </p>
      {!review.canOverride ? null : writing ? (
        <OverrideForm vm={vm} onClose={() => setWriting(false)} />
      ) : (
        <button
          type="button"
          className="ghost-button pull-button"
          onClick={() => setWriting(true)}
        >
          Merge without approval
        </button>
      )}
    </>
  );
}

function OverrideForm({
  vm,
  onClose,
}: Readonly<{ vm: PullRequestReviewViewModel; onClose: () => void }>) {
  const [reason, setReason] = useState('');
  const ready = reason.trim().length >= OVERRIDE_REASON_MIN_LENGTH;
  return (
    <form
      className="pull-form"
      onSubmit={(event) => {
        event.preventDefault();
        void vm.merge(reason.trim());
      }}
    >
      <label>
        <span>Why can this not wait?</span>
        <textarea
          autoFocus
          rows={3}
          value={reason}
          disabled={vm.merging}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <p className="ws-hint">
        At least {OVERRIDE_REASON_MIN_LENGTH} characters. It is kept in the
        Audit tab.
      </p>
      <div className="pull-actions">
        <button
          type="submit"
          className="primary-button pull-button"
          disabled={vm.merging || !ready}
        >
          {vm.merging ? 'Merging…' : 'Merge anyway'}
        </button>
        <button
          type="button"
          className="ghost-button pull-button"
          disabled={vm.merging}
          onClick={onClose}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
