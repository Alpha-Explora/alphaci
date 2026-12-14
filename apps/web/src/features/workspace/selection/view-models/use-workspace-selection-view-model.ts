'use client';

/* Preserve local-storage hydration and the initial workspace probe timing. */
/* eslint-disable react-hooks/set-state-in-effect */

import { useCallback, useEffect, useState } from 'react';

import type { CapabilityAvailability } from '@/features/capabilities/current';

import { getVisibleTeams, getWorkspaces } from '../data/workspace-repository';
import { useWorkspaceSelection } from '../views/workspace-selection-context';
import {
  adminOtherTeams,
  WORKSPACES_OFF,
  type WorkspaceSummary,
  type WorkspaceList,
  type WorkspacesMeResponse,
} from '../model/workspace-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type WorkspaceSelectionStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface WorkspaceSelectionViewModel {
  workspaces: WorkspaceList | null;
  /** A platform admin's non-member teams; empty for everybody else. */
  otherTeams: WorkspaceSummary[];
  status: WorkspaceSelectionStatus;
  error: string | null;
  loadWorkspaces: () => Promise<void>;
}

const NO_TEAMS: WorkspaceSummary[] = [];

/**
 * The other-teams list for a platform admin, or none. A failure here only
 * costs the extra heading, never the admin's own teams, so it resolves empty.
 */
async function loadOtherTeams(
  includeOtherTeams: boolean,
  members: Promise<WorkspacesMeResponse>,
): Promise<WorkspaceSummary[]> {
  if (!includeOtherTeams) return NO_TEAMS;
  try {
    const [mine, visible] = await Promise.all([members, getVisibleTeams()]);
    return adminOtherTeams(mine.items, visible);
  } catch {
    return NO_TEAMS;
  }
}

/**
 * Owns the workspace list request while the context owns selection persistence.
 *
 * Nothing is requested until `/capabilities` reports workspaces on. Reported
 * off, the list is `WORKSPACES_OFF` and is published so a remembered team is
 * cleared, as it was when the API itself answered `enabled: false`.
 *
 * For a platform admin it also reads every team (`/groups`) in parallel and
 * publishes both lists in ONE update, so a remembered selection of a team the
 * admin is not in survives validation instead of being reset to their first
 * own team while the second request is still in flight.
 */
export function useWorkspaceSelectionViewModel(options: {
  /** False for a guest: there is nobody to list workspaces for. */
  enabled: boolean;
  /** What `/capabilities` reports for workspaces. */
  capability: CapabilityAvailability;
  /** Platform admins only: also list the teams they are not a member of. */
  includeOtherTeams?: boolean;
}): WorkspaceSelectionViewModel {
  const { enabled, capability, includeOtherTeams = false } = options;
  const shouldLoad = enabled && capability === 'enabled';
  const featureOff = enabled && capability === 'disabled';
  const { setWorkspaces, registerWorkspaceRefresh } = useWorkspaceSelection();
  const [workspaces, setWorkspacesState] = useState<WorkspaceList | null>(null);
  const [otherTeams, setOtherTeams] = useState<WorkspaceSummary[]>(NO_TEAMS);
  const [status, setStatus] = useState<WorkspaceSelectionStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const requests = useLatestRequestSequence();

  const loadWorkspaces = useCallback(async () => {
    if (!shouldLoad) return;
    const lease = requests.begin();
    setStatus('loading');
    setError(null);
    const members = getWorkspaces();
    const others = loadOtherTeams(includeOtherTeams, members);
    try {
      const [response, otherList] = await Promise.all([members, others]);
      if (!lease.isCurrent()) return;
      setWorkspacesState(response);
      setOtherTeams(otherList);
      setWorkspaces(response, otherList);
      setStatus('ready');
    } catch {
      if (!lease.isCurrent()) return;
      const unavailable: WorkspaceList = { enabled: false, items: [] };
      setWorkspacesState(unavailable);
      setOtherTeams(NO_TEAMS);
      setWorkspaces(null, NO_TEAMS);
      setStatus('error');
      setError('Workspaces are unavailable right now.');
    }
  }, [shouldLoad, includeOtherTeams, setWorkspaces, requests]);

  useEffect(() => {
    registerWorkspaceRefresh(() => {
      void loadWorkspaces();
    });
  }, [loadWorkspaces, registerWorkspaceRefresh]);

  useEffect(() => {
    if (!shouldLoad) return;
    void loadWorkspaces();
  }, [shouldLoad, loadWorkspaces]);

  useEffect(() => {
    if (featureOff) setWorkspaces(WORKSPACES_OFF, NO_TEAMS);
  }, [featureOff, setWorkspaces]);

  if (featureOff) {
    return {
      workspaces: WORKSPACES_OFF,
      otherTeams: NO_TEAMS,
      status: 'ready',
      error: null,
      loadWorkspaces,
    };
  }
  return { workspaces, otherTeams, status, error, loadWorkspaces };
}
