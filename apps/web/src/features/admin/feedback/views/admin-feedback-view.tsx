'use client';

import './admin-feedback.css';

import { PageTitle } from '@/shared/layout/page-strip';
import {
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STATUS_FILTERS,
  FEEDBACK_STATUS_TEXT,
} from '../../model/admin-rules';
import type { FeedbackRecord } from '../../model/admin-types';
import { AdminError } from '../../views/admin-error';
import {
  useAdminFeedbackViewModel,
  type AdminFeedbackViewModel,
} from '../view-models/use-admin-feedback-view-model';

const SENT = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function AdminFeedbackView() {
  const vm = useAdminFeedbackViewModel();
  return (
    <section aria-label="Feedback">
      <PageTitle>Admin</PageTitle>
      <div className="admin-head">
        <h2>Feedback</h2>
        <div
          className="admin-feedback__filters"
          role="group"
          aria-label="Show feedback by status"
        >
          {FEEDBACK_STATUS_FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={vm.filter === option.value}
              onClick={() => vm.setFilter(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <FeedbackContent vm={vm} />
    </section>
  );
}

function FeedbackContent({ vm }: Readonly<{ vm: AdminFeedbackViewModel }>) {
  if (vm.status === 'loading')
    return <p className="admin-text">Loading feedback…</p>;
  if (vm.error)
    return (
      <AdminError message={vm.error}>
        <button className="error-retry-btn" type="button" onClick={vm.retry}>
          Retry
        </button>
      </AdminError>
    );
  if (vm.items.length === 0)
    return (
      <p className="admin-card admin-empty">
        {vm.filter === 'all' ? 'No feedback yet.' : 'Nothing with this status.'}
      </p>
    );
  return (
    <ul className="admin-card admin-feedback__list">
      {vm.items.map((item) => (
        <FeedbackRow
          key={item.id}
          item={item}
          busy={vm.busyId === item.id}
          onAdvance={() => void vm.advance(item)}
        />
      ))}
    </ul>
  );
}

function FeedbackRow({
  item,
  busy,
  onAdvance,
}: Readonly<{ item: FeedbackRecord; busy: boolean; onAdvance: () => void }>) {
  const status = FEEDBACK_STATUS_TEXT[item.status];
  return (
    <li>
      <div className="admin-feedback__main">
        <h3>
          {item.subject}
          <span className={`status-chip status-chip-${status.tone}`}>
            {status.label}
          </span>
        </h3>
        <p className="admin-text admin-feedback__body">{item.body}</p>
        <p className="admin-note">
          {FEEDBACK_CATEGORY_LABELS[item.category]} ·{' '}
          {item.userLogin ?? item.userId} ·{' '}
          {SENT.format(new Date(item.createdAt))}
        </p>
      </div>
      <button
        type="button"
        className="ghost-button"
        disabled={busy}
        onClick={onAdvance}
        aria-label={`${status.next}: ${item.subject}`}
      >
        {status.next}
      </button>
    </li>
  );
}
