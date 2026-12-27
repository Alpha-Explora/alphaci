'use client';

import type { WorkspaceSummary } from '@/shared/api/contracts';
import { countWorkspaces, teamChoiceState } from '../model/setup-tab-rules';

function TeamPicker({
  onChangeWorkspace,
  selectedWorkspaceId,
  workspaces,
}: Readonly<{
  onChangeWorkspace?: (workspaceId: string | null) => void;
  selectedWorkspaceId?: string | null;
  workspaces?: WorkspaceSummary[] | null;
}>) {
  return (
    <label className="wizard-field setup-team">
      <span className="wizard-field__label">Team</span>
      <select
        className="premium-input"
        value={selectedWorkspaceId ?? ''}
        data-testid="setup-workspace-select"
        onChange={(event) => onChangeWorkspace?.(event.target.value || null)}
      >
        <option value="">Select a team…</option>
        {workspaces?.map((workspace) => (
          <option key={workspace.id} value={workspace.id}>
            {workspace.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function TargetProjectLine({
  label,
  onClearProject,
}: Readonly<{ label: string; onClearProject: (() => void) | null }>) {
  return (
    <p
      className="setup-target-project"
      role="status"
      data-testid="setup-target-project"
    >
      <span>
        Project: <strong>{label}</strong>
      </span>
      {onClearProject ? (
        <button type="button" className="inline-link" onClick={onClearProject}>
          Change team
        </button>
      ) : null}
    </p>
  );
}

export function SetupTeamScope({
  creationScope,
  isExistingMode,
  onChangeWorkspace,
  onClearProject = null,
  projectKnown = false,
  selectedWorkspaceId,
  workspaces,
  targetProjectLabel,
}: Readonly<{
  creationScope: 'choose-team' | 'in-team';
  isExistingMode: boolean;
  onChangeWorkspace?: (workspaceId: string | null) => void;
  onClearProject?: (() => void) | null;
  projectKnown?: boolean;
  selectedWorkspaceId?: string | null;
  workspaces?: WorkspaceSummary[] | null;
  targetProjectLabel?: string | null;
}>) {
  if (isExistingMode) {
    return null;
  }
  if (projectKnown && targetProjectLabel) {
    return (
      <TargetProjectLine
        label={targetProjectLabel}
        onClearProject={countWorkspaces(workspaces) > 1 ? onClearProject : null}
      />
    );
  }

  const team = teamChoiceState({
    creationScope,
    workspaceCount: countWorkspaces(workspaces),
    selectedWorkspaceId,
  });
  if (team.needsTeamChoice) {
    return (
      <TeamPicker
        onChangeWorkspace={onChangeWorkspace}
        selectedWorkspaceId={selectedWorkspaceId}
        workspaces={workspaces}
      />
    );
  }
  if (team.hasNoTeam) {
    return (
      <p
        className="wizard-notice wizard-notice--alert setup-team"
        role="status"
      >
        You are not in a team yet. Ask an admin to add you to one first.
      </p>
    );
  }
  return null;
}
