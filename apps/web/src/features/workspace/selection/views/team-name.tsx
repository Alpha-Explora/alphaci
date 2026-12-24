'use client';

import {
  APP_ROLE_BADGE_LABELS,
  canCreateWorkspace,
  teamNameKind,
  type WorkspaceAppRole,
  type WorkspaceList,
} from '../model/workspace-types';
import type { WorkspaceSelectionStatus } from '../view-models/use-workspace-selection-view-model';

function RetryNotice({
  message,
  action,
  onRetry,
}: Readonly<{ message: string; action: string; onRetry: () => void }>) {
  return (
    <p className="sidebar-team-notice" role="status">
      {message}{' '}
      <button type="button" className="inline-link" onClick={onRetry}>
        {action}
      </button>
    </p>
  );
}

export function TeamName({
  name,
  teamCount,
  workspaces,
  appRole,
  status,
  onRetry,
}: Readonly<{
  name: string | null;
  teamCount: number;
  workspaces: WorkspaceList | null;
  appRole: WorkspaceAppRole;
  status: WorkspaceSelectionStatus;
  onRetry: () => void;
}>) {
  const kind = teamNameKind(
    name ? 'ready' : status,
    workspaces,
    teamCount,
    canCreateWorkspace(appRole),
  );
  switch (kind) {
    case 'disabled':
      return null;
    case 'error':
      return (
        <RetryNotice
          message="Teams unavailable."
          action="Retry"
          onRetry={onRetry}
        />
      );
    case 'loading':
      return <p className="sidebar-team-notice">Loading teams…</p>;
    case 'no-team':
      return (
        <RetryNotice
          message={`No team yet. Ask an admin to add you to one. Signed in as ${APP_ROLE_BADGE_LABELS[appRole]}.`}
          action="Check again"
          onRetry={onRetry}
        />
      );
    case 'create':
      return (
        <p className="sidebar-team-notice" role="status">
          No team yet. Add one with the + on the left.
        </p>
      );
    case 'team':
      return (
        <p className="sidebar-team-name" title={name ?? undefined}>
          {name}
        </p>
      );
  }
}
