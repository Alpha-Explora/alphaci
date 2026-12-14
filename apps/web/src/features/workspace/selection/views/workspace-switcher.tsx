'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { CreateGroupDialog } from '@/features/groups/create';
import {
  APP_ROLE_BADGE_LABELS,
  canCreateWorkspace,
  selectableWorkspaces,
  workspaceSwitcherKind,
  type WorkspaceAppRole,
  type WorkspaceSummary,
  type WorkspaceList,
} from '../model/workspace-types';
import type { WorkspaceSelectionStatus } from '../view-models/use-workspace-selection-view-model';
import { PlusIcon, WorkspacePicker } from './workspace-picker';
import { useWorkspaceSelection } from './workspace-selection-context';

const NO_OTHER_TEAMS: readonly WorkspaceSummary[] = [];

function findCurrentWorkspace(
  items: WorkspaceSummary[],
  selectedWorkspaceId: string | null,
  selectedWorkspace: WorkspaceSummary | null,
) {
  return (
    items.find((workspace) => workspace.id === selectedWorkspaceId) ??
    selectedWorkspace ??
    items[0] ??
    null
  );
}

function SwitcherRetryNotice({
  message,
  action,
  onRetry,
}: Readonly<{ message: string; action: string; onRetry?: () => void }>) {
  return (
    <div className="team-switcher team-switcher--notice" role="status">
      <span>{message}</span>
      {onRetry ? (
        <button type="button" className="inline-link" onClick={onRetry}>
          {action}
        </button>
      ) : null}
    </div>
  );
}

function SwitcherLoadingNotice() {
  return (
    <div className="team-switcher team-switcher--notice" aria-hidden="true">
      <span>Loading workspaces…</span>
    </div>
  );
}

function NoTeamNotice({
  appRole,
  onRetry,
}: Readonly<{ appRole?: WorkspaceAppRole | null; onRetry?: () => void }>) {
  return (
    <div className="team-switcher team-switcher--notice" role="status">
      <span>No team yet — ask an admin to add you to one</span>
      <span className="team-switcher-role-hint">
        Signed in as {APP_ROLE_BADGE_LABELS[appRole ?? 'member']}
      </span>
      {onRetry ? (
        <button type="button" className="inline-link" onClick={onRetry}>
          Check again
        </button>
      ) : null}
    </div>
  );
}

function createdWorkspaceHandler(
  setSelectedWorkspaceId: (id: string | null) => void,
  navigate: (href: string) => void,
  onWorkspaceCreated?: (workspaceId: string) => void,
) {
  return (group: { id: string }) => {
    setSelectedWorkspaceId(group.id);
    onWorkspaceCreated?.(group.id);
    navigate(
      `/workflows?${new URLSearchParams({ group: group.id, created: 'workspace' })}`,
    );
  };
}

function EmptyWorkspaceCreate({
  createOpen,
  setCreateOpen,
  onCreated,
}: Readonly<{
  createOpen: boolean;
  setCreateOpen: (open: boolean) => void;
  onCreated: (group: { id: string }) => void;
}>) {
  return (
    <div className="team-switcher">
      <button
        type="button"
        className="team-switcher-trigger team-switcher-create"
        data-testid="create-workspace-button"
        onClick={() => setCreateOpen(true)}
      >
        <PlusIcon />
        <span className="team-switcher-trigger-label">Create workspace</span>
      </button>
      <CreateGroupDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={onCreated}
      />
    </div>
  );
}

function PickerWithCreate({
  items,
  otherTeams,
  current,
  canCreate,
  createOpen,
  setCreateOpen,
  setSelectedWorkspaceId,
  onCreated,
  onSwitch,
}: Readonly<{
  items: WorkspaceSummary[];
  otherTeams: readonly WorkspaceSummary[];
  current: WorkspaceSummary | null;
  canCreate: boolean;
  createOpen: boolean;
  setCreateOpen: (open: boolean) => void;
  setSelectedWorkspaceId: (id: string | null) => void;
  onCreated: (group: { id: string }) => void;
  onSwitch?: (workspaceId: string) => void;
}>) {
  return (
    <>
      <WorkspacePicker
        items={items}
        otherTeams={otherTeams}
        current={current}
        canCreate={canCreate}
        onSelect={(id) => {
          setSelectedWorkspaceId(id);
          onSwitch?.(id);
        }}
        onCreate={() => setCreateOpen(true)}
      />
      {canCreate ? (
        <CreateGroupDialog
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreated={onCreated}
        />
      ) : null}
    </>
  );
}

export function WorkspaceSwitcher({
  workspaces,
  otherTeams = NO_OTHER_TEAMS,
  appRole,
  status = 'ready',
  onRetry,
  onWorkspaceCreated,
  onSwitch,
}: Readonly<{
  workspaces: WorkspaceList | null;
  otherTeams?: readonly WorkspaceSummary[];
  appRole?: WorkspaceAppRole | null;
  status?: WorkspaceSelectionStatus;
  onRetry?: () => void;
  onWorkspaceCreated?: (workspaceId: string) => void;
  onSwitch?: (workspaceId: string) => void;
}>) {
  const { selectedWorkspace, selectedWorkspaceId, setSelectedWorkspaceId } =
    useWorkspaceSelection();
  const [createOpen, setCreateOpen] = useState(false);
  const router = useRouter();

  const items = workspaces?.items ?? [];
  const selectable = selectableWorkspaces(workspaces, otherTeams);
  const canCreate = canCreateWorkspace(appRole);
  const current = findCurrentWorkspace(
    selectable,
    selectedWorkspaceId,
    selectedWorkspace,
  );
  const onCreated = createdWorkspaceHandler(
    setSelectedWorkspaceId,
    router.push,
    onWorkspaceCreated,
  );
  const kind = workspaceSwitcherKind(
    status,
    workspaces,
    selectable.length,
    canCreate,
  );

  if (kind === 'error') {
    return (
      <SwitcherRetryNotice
        message="Workspaces unavailable"
        action="Retry"
        onRetry={onRetry}
      />
    );
  }
  if (kind === 'disabled') return null;
  if (kind === 'loading') return <SwitcherLoadingNotice />;
  if (kind === 'no-team')
    return <NoTeamNotice appRole={appRole} onRetry={onRetry} />;
  if (kind === 'create') {
    return (
      <EmptyWorkspaceCreate
        createOpen={createOpen}
        setCreateOpen={setCreateOpen}
        onCreated={onCreated}
      />
    );
  }
  return (
    <PickerWithCreate
      items={items}
      otherTeams={otherTeams}
      current={current}
      canCreate={canCreate}
      createOpen={createOpen}
      setCreateOpen={setCreateOpen}
      setSelectedWorkspaceId={setSelectedWorkspaceId}
      onCreated={onCreated}
      onSwitch={onSwitch}
    />
  );
}
