'use client';

import { PersonName } from '@/features/people/names';
import type { AppRole } from '@/shared/api/contracts';
import { relativeTime } from '@/features/runs';
import type { PullRequestSummary } from '@/features/projects';

import './pull-requests.css';
import { pullRequestState } from '../../model/pull-request-view-rules';
import {
  usePullRequestsViewModel,
  type PullRequestStateFilter,
  type PullRequestsViewModel,
} from '../../view-models/use-pull-requests-view-model';
import { CreatePullRequestView } from './create-pull-request-view';
import { StateIcon } from './pull-request-glyphs';
import { PullRequestView } from './pull-request-view';
import { WorkspaceError, WorkspaceLoading } from './workspace-states';

const FILTERS: ReadonlyArray<{ id: PullRequestStateFilter; label: string }> = [
  { id: 'open', label: 'Open' },
  { id: 'closed', label: 'Closed' },
  { id: 'all', label: 'All' },
];

const EMPTY: Readonly<Record<PullRequestStateFilter, string>> = {
  open: 'No open pull requests.',
  closed: 'No closed pull requests.',
  all: 'No pull requests yet.',
};

export function PullRequestsTab({
  projectId,
  appRole,
  viewerLogin,
  onOpenPoStudio,
  initialFocusNumber,
}: Readonly<{
  projectId: string;
  appRole?: AppRole;
  viewerLogin?: string | null;
  onOpenPoStudio?: () => void;
  initialFocusNumber?: number | null;
}>) {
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
      {vm.focusNumber === null ? (
        <PullRequestList vm={vm} canCreate={appRole !== 'qa'} />
      ) : (
        <PullRequestView
          key={vm.focusNumber}
          projectId={projectId}
          pullNumber={vm.focusNumber}
          appRole={appRole}
          onBack={vm.closePullRequest}
          onMerged={vm.handleMerged}
          onOpenPoStudio={onOpenPoStudio}
        />
      )}
    </div>
  );
}

function PullRequestList({
  vm,
  canCreate,
}: Readonly<{ vm: PullRequestsViewModel; canCreate: boolean }>) {
  return (
    <>
      <div className="pull-toolbar">
        <div
          className="pull-filter"
          role="group"
          aria-label="Pull request state"
        >
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={vm.filter === id}
              onClick={() => vm.changeFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        {canCreate ? (
          <button
            type="button"
            className="primary-button pull-button"
            onClick={vm.startComposing}
          >
            New pull request
          </button>
        ) : null}
      </div>
      <PullRequestRows vm={vm} />
    </>
  );
}

function PullRequestRows({ vm }: Readonly<{ vm: PullRequestsViewModel }>) {
  if (vm.status === 'loading') return <WorkspaceLoading rows={4} />;
  if (vm.error) return <WorkspaceError message={vm.error} onRetry={vm.retry} />;
  if (vm.items.length === 0)
    return <p className="pull-none">{EMPTY[vm.filter]}</p>;
  return (
    <ul className="pull-list">
      {vm.items.map((pr) => (
        <li key={pr.number}>
          <PullRequestRow
            pr={pr}
            onOpen={() => vm.openPullRequest(pr.number)}
          />
        </li>
      ))}
    </ul>
  );
}

function PullRequestRow({
  pr,
  onOpen,
}: Readonly<{ pr: PullRequestSummary; onOpen: () => void }>) {
  return (
    <button type="button" className="pull-row" onClick={onOpen}>
      <StateIcon state={pullRequestState(pr)} />
      <span className="pull-row__main">
        <strong>{pr.title}</strong>
        <small>
          #{pr.number}
          {pr.author ? (
            <>
              {' '}
              by <PersonName login={pr.author} />
            </>
          ) : null}
          , {relativeTime(pr.updatedAt)}
        </small>
      </span>
      <span className="pull-row__route">
        {pr.headRef} → {pr.baseRef}
      </span>
    </button>
  );
}
