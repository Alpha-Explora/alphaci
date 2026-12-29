'use client';

import { useNameOf } from '@/features/people/names';
import {
  DownloadIcon,
  FilterIcon,
  ToolMenu,
  ToolSearch,
} from '@/shared/ui/tool-bar';

import {
  auditSyncButtonLabel,
  auditSyncLine,
} from '../model/audit-event-rules';
import {
  activeAuditFilters,
  AUDIT_TIMES,
  AUDIT_TYPES,
  choiceFrom,
  NO_AUDIT_FILTERS,
} from '../model/audit-filter-rules';
import type { ProjectAuditViewModel } from '../view-models/use-project-audit-view-model';

type Audit = Readonly<{ audit: ProjectAuditViewModel }>;

function SyncLine({ audit }: Audit) {
  const line = auditSyncLine(audit.githubSync, audit.readAt);
  if (!line) return null;
  return (
    <div className="audit-trail__sync" data-tone={line.tone}>
      <p role="status">{line.text}</p>
      <button
        type="button"
        disabled={audit.syncing}
        onClick={() => void audit.syncNow()}
      >
        {auditSyncButtonLabel(audit.syncing)}
      </button>
    </div>
  );
}

function Choice({
  label,
  value,
  options,
  onChange,
}: Readonly<{
  label: string;
  value: string;
  options: ReadonlyArray<{ id: string; label: string }>;
  onChange: (value: string) => void;
}>) {
  return (
    <label className="tool-menu__field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function FilterTool({ audit }: Audit) {
  const nameOf = useNameOf();
  const { filters, setFilters } = audit;
  const count = activeAuditFilters(filters);
  return (
    <ToolMenu label="Filter" icon={<FilterIcon />} count={count}>
      {() => (
        <>
          <Choice
            label="Type"
            value={filters.category}
            options={AUDIT_TYPES}
            onChange={(value) =>
              setFilters({ category: choiceFrom(AUDIT_TYPES, value, '') })
            }
          />
          <Choice
            label="Person"
            value={filters.actorId}
            options={[
              { id: '', label: 'Everyone' },
              ...audit.people.map(({ id, login }) => ({
                id,
                label:
                  nameOf(login) === login
                    ? login
                    : `${nameOf(login)} (@${login})`,
              })),
            ]}
            onChange={(actorId) => setFilters({ actorId })}
          />
          <Choice
            label="When"
            value={filters.when}
            options={AUDIT_TIMES}
            onChange={(value) =>
              setFilters({ when: choiceFrom(AUDIT_TIMES, value, 'any') })
            }
          />
          {audit.repositories.length > 1 ? (
            <Choice
              label="Repository"
              value={filters.repositoryId}
              options={[
                { id: '', label: 'Whole Project' },
                ...audit.repositories.map(({ id, name }) => ({
                  id,
                  label: name,
                })),
              ]}
              onChange={(repositoryId) => setFilters({ repositoryId })}
            />
          ) : null}
          {count > 0 ? (
            <button
              type="button"
              onClick={() =>
                setFilters({ ...NO_AUDIT_FILTERS, search: filters.search })
              }
            >
              Clear filters
            </button>
          ) : null}
        </>
      )}
    </ToolMenu>
  );
}

function Notices({ audit }: Audit) {
  return (
    <>
      {audit.syncError ? (
        <p className="error-text audit-trail__notice" role="alert">
          {audit.syncError}
          {audit.syncSignInHref ? (
            <>
              {' '}
              <a href={audit.syncSignInHref}>Sign in again</a>
            </>
          ) : null}
        </p>
      ) : null}
      {audit.filterError ? (
        <p className="error-text audit-trail__notice" role="alert">
          {audit.filterError}
        </p>
      ) : null}
      {audit.exportNote ? (
        <p className="audit-trail__notice" role="status">
          {audit.exportNote}
        </p>
      ) : null}
    </>
  );
}

export function AuditToolbar({
  audit,
  titleId,
  fileName,
}: Audit & Readonly<{ titleId: string; fileName: string }>) {
  const usable = audit.status === 'ready' && audit.recording;
  return (
    <>
      <div className="tool-bar">
        <h2 className="tool-bar__title" id={titleId}>
          Audit trail
        </h2>
        {usable ? <SyncLine audit={audit} /> : null}
        {usable ? (
          <div className="tool-bar__tools">
            <ToolSearch
              aria-label="Search the audit trail"
              value={audit.filters.search}
              onChange={(event) =>
                audit.setFilters({ search: event.target.value })
              }
            />
            <FilterTool audit={audit} />
            <button
              type="button"
              className="tool-button"
              disabled={audit.exporting || audit.rows.length === 0}
              onClick={() => void audit.exportCsv(fileName)}
            >
              <DownloadIcon />
              {audit.exporting ? 'Exporting...' : 'Export'}
            </button>
          </div>
        ) : null}
      </div>
      <Notices audit={audit} />
    </>
  );
}
