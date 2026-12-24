'use client';

import './audit-tab.css';

import { useId, useState } from 'react';

import type { ProvisionedProject } from '@/features/projects';

import { auditClock, auditDays } from '../model/audit-day-rules';
import {
  auditAbsoluteTime,
  auditEmptyMessage,
  auditLoadMoreLabel,
  pushCommitsToggleLabel,
  type AuditRow,
} from '../model/audit-event-rules';
import type { ProjectAuditViewModel } from '../view-models/use-project-audit-view-model';
import type { ProjectDetailTabsViewModel } from '../view-models/use-project-detail-tabs-view-model';
import { AuditToolbar } from './audit-toolbar';

export function AuditTab({
  project,
  vm,
}: Readonly<{
  project: ProvisionedProject;
  vm: ProjectDetailTabsViewModel;
  dangerZone?: React.ReactNode;
}>) {
  return (
    <section className="audit-trail" aria-labelledby="audit-trail-title">
      <AuditToolbar
        audit={vm.audit}
        titleId="audit-trail-title"
        fileName={project.repoFullName}
      />
      <AuditBody audit={vm.audit} />
    </section>
  );
}

function LoadingRows() {
  return (
    <ul
      className="audit-trail__list"
      aria-busy="true"
      aria-label="Loading audit events"
    >
      {[0, 1, 2].map((key) => (
        <li
          key={key}
          className="audit-trail__row audit-trail__row--skeleton"
          aria-hidden="true"
        />
      ))}
    </ul>
  );
}

function AuditBody({ audit }: Readonly<{ audit: ProjectAuditViewModel }>) {
  if (audit.status === 'error') {
    return (
      <p className="error-text" role="alert" style={{ margin: 0 }}>
        {audit.error}
      </p>
    );
  }
  if (audit.status === 'loading') return <LoadingRows />;
  if (audit.rows.length === 0) {
    return (
      <p
        className="audit-trail__empty"
        data-recording={audit.recording ? 'on' : 'off'}
      >
        {auditEmptyMessage(audit.recording, audit.narrowed)}
      </p>
    );
  }
  return (
    <div className="audit-trail__days" aria-busy={audit.refreshing}>
      {auditDays(audit.rows, new Date(audit.readAt)).map((day) => (
        <section key={day.key} aria-label={day.label}>
          <h3 className="audit-trail__day">{day.label}</h3>
          <ol className="audit-trail__list">
            {day.rows.map((row) => (
              <AuditEventRow
                key={row.id}
                row={row}
                named={audit.repositories.length > 1}
              />
            ))}
          </ol>
        </section>
      ))}
      <LoadMore audit={audit} />
    </div>
  );
}

function AuditEventRow({
  row,
  named,
}: Readonly<{ row: AuditRow; named: boolean }>) {
  return (
    <li
      className="audit-trail__row"
      data-event={row.eventCode}
      data-scope={row.scope}
      data-trouble={row.trouble || undefined}
    >
      <time dateTime={row.createdAt} title={auditAbsoluteTime(row.createdAt)}>
        {auditClock(row.createdAt)}
      </time>
      <span className="audit-trail__actor">{row.actor}</span>
      <div className="audit-trail__body">
        <p className="audit-trail__what">
          <strong className="audit-trail__label">{row.label}</strong>
          {row.detail ? (
            <span className="audit-trail__detail">{row.detail}</span>
          ) : null}
        </p>
        {row.commits.length > 0 ? <PushCommits row={row} /> : null}
      </div>
      <span className="audit-trail__from">
        {named && row.repository ? <span>{row.repository}</span> : null}
        {row.scope === 'github' ? (
          <span
            className="audit-trail__source"
            title="Read from GitHub, not done in AlphaCI"
          >
            GitHub
          </span>
        ) : null}
        {row.restored ? (
          <span title="Recovered after it was first missed">Restored</span>
        ) : null}
      </span>
    </li>
  );
}

function PushCommits({ row }: Readonly<{ row: AuditRow }>) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <div className="audit-trail__push">
      <button
        type="button"
        className="audit-trail__push-toggle"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
      >
        {pushCommitsToggleLabel(row.commits.length + row.moreCommits, open)}
      </button>
      {open ? (
        <ul className="audit-trail__commits" id={listId}>
          {row.commits.map((commit) => (
            <li key={commit.sha} className="audit-trail__commit">
              <code className="audit-trail__sha" title={commit.sha}>
                {commit.shortSha}
              </code>
              <span className="audit-trail__commit-title">{commit.title}</span>
            </li>
          ))}
          {row.moreCommits > 0 ? (
            <li className="audit-trail__commit">
              and {row.moreCommits} more not listed
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

function LoadMore({ audit }: Readonly<{ audit: ProjectAuditViewModel }>) {
  if (!audit.hasMore) return null;
  return (
    <div className="audit-trail__more">
      <button
        type="button"
        className="ghost-button audit-trail__more-button"
        disabled={audit.loadingMore}
        onClick={() => void audit.loadMore()}
      >
        {auditLoadMoreLabel(audit.loadingMore)}
      </button>
      {audit.loadMoreError ? (
        <p className="error-text" role="alert" style={{ margin: 0 }}>
          {audit.loadMoreError}
        </p>
      ) : null}
    </div>
  );
}
