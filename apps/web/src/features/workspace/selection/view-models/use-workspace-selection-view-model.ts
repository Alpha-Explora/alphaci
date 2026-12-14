'use client';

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
  otherTeams: WorkspaceSummary[];
  status: WorkspaceSelectionStatus;
  error: string | null;
  loadWorkspaces: () => Promise<void>;
}

const NO_TEAMS: WorkspaceSummary[] = [];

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

export function useWorkspaceSelectionViewModel(options: {
  enabled: boolean;
  capability: CapabilityAvailability;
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
