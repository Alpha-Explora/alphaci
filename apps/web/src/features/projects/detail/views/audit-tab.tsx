'use client';

import { useNameOf } from '@/features/people/names';
import './audit-tab.css';

import { useId, useState } from 'react';

import type { ProvisionedProject } from '@/features/projects';
import type { ProjectAuditPerson } from '@/shared/api/contracts';

import {
  auditAbsoluteTime,
  auditEmptyMessage,
  auditLoadMoreLabel,
  pushCommitsToggleLabel,
  type AuditRow,
} from '../model/audit-event-rules';
import { auditActor, auditClock, auditDate } from '../model/audit-person-rules';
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

function AuditBody({ audit }: Readonly<{ audit: ProjectAuditViewModel }>) {
  if (audit.status === 'error') {
    return (
      <p className="error-text" role="alert" style={{ margin: 0 }}>
        {audit.error}
      </p>
    );
  }
  if (audit.status === 'loading') {
    return (
      <div
        className="audit-trail__loading"
        aria-busy="true"
        aria-label="Loading audit events"
        role="status"
      />
    );
  }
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
    <>
      <table
        className="audit-trail__table"
        aria-labelledby="audit-trail-title"
        aria-busy={audit.refreshing}
      >
        <thead>
          <tr>
            <th scope="col">User</th>
            <th scope="col">Action</th>
            <th scope="col">Description</th>
            <th scope="col">Reference</th>
            <th scope="col">Date and time</th>
          </tr>
        </thead>
        <tbody>
          {audit.rows.map((row) => (
            <AuditEventRow key={row.id} row={row} people={audit.people} />
          ))}
        </tbody>
      </table>
      <LoadMore audit={audit} />
    </>
  );
}

function ActorCell({
  row,
  people,
}: Readonly<{ row: AuditRow; people: readonly ProjectAuditPerson[] }>) {
  const { name, role, avatarUrl } = auditActor(row, people);
  const shown = useNameOf()(name);
  const under = [role, shown === name ? null : `@${name}`]
    .filter(Boolean)
    .join(' · ');
  return (
    <td className="audit-trail__user">
      <span className="audit-trail__photo" aria-hidden="true">
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="" loading="lazy" />
        ) : (
          shown.slice(0, 1).toUpperCase()
        )}
      </span>
      <span className="audit-trail__who">
        <span className="audit-trail__actor">{shown}</span>
        {under ? <small>{under}</small> : null}
      </span>
    </td>
  );
}

function AuditEventRow({
  row,
  people,
}: Readonly<{ row: AuditRow; people: readonly ProjectAuditPerson[] }>) {
  return (
    <tr
      className="audit-trail__row"
      data-event={row.eventCode}
      data-scope={row.scope}
    >
      <ActorCell row={row} people={people} />
      <td className="audit-trail__action" data-tone={row.tone}>
        {row.action}
      </td>
      <td className="audit-trail__description">
        {row.title ? (
          <span className="audit-trail__title">{row.title}</span>
        ) : null}
        {row.detail ? <small>{row.detail}</small> : null}
        {row.commits.length > 0 ? <PushCommits row={row} /> : null}
      </td>
      <td className="audit-trail__reference" title={row.reference ?? undefined}>
        {row.reference}
        {row.restored ? (
          <small title="Recovered after it was first missed">Restored</small>
        ) : null}
      </td>
      <td className="audit-trail__when">
        <time dateTime={row.createdAt} title={auditAbsoluteTime(row.createdAt)}>
          {auditDate(row.createdAt)}
          <small>{auditClock(row.createdAt)}</small>
        </time>
      </td>
    </tr>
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
        {pushCommitsToggleLabel(open)}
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
