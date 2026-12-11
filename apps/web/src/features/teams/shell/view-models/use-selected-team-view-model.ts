'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { useCapabilities } from '@/features/capabilities/current';
import { useWorkspaceSelection } from '@/features/workspace/selection';

import { teamsRepository } from '../../data/teams-repository';
import { resolveSelectedTeam, toUserError } from '../../model/teams-rules';
import type {
  ProvisionedProject,
  Team,
  TeamsStatus,
} from '../../model/teams-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface SelectedTeamViewModel {
  team: Team | null;
  projects: ProvisionedProject[];
  status: TeamsStatus;
  error: string | null;
  reload: () => void;
  refreshTeam: () => void;
  qaChecklistsEnabled: boolean;
  capabilitiesKnown: boolean;
}

export function useSelectedTeamViewModel(options: {
  guest: boolean;
  enabled: boolean;
  loadProjects?: boolean;
}): SelectedTeamViewModel {
  const { guest, enabled, loadProjects = false } = options;
  const { selectedWorkspaceId, refreshWorkspaces } = useWorkspaceSelection();
  const { qaChecklistsEnabled, status: capabilitiesStatus } = useCapabilities();

  const [teams, setTeams] = useState<Team[] | null>(null);
  const [loaded, setLoaded] = useState<{
    teamId: string;
    items: ProvisionedProject[];
  } | null>(null);
  const [fetchStatus, setFetchStatus] = useState<TeamsStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const teamRequests = useLatestRequestSequence();
  const projectRequests = useLatestRequestSequence();

  const team = useMemo(
    () => resolveSelectedTeam(teams, selectedWorkspaceId),
    [teams, selectedWorkspaceId],
  );
  const teamId = team?.id ?? null;

  useEffect(() => {
    if (!enabled || guest) return;

    const lease = teamRequests.begin();

    teamsRepository
      .list()
      .then((loadedTeams) => {
        if (!lease.isCurrent()) return;
        setTeams(loadedTeams);
        setError(null);
        setFetchStatus('ready');
      })
      .catch((err: unknown) => {
        if (!lease.isCurrent()) return;
        setTeams([]);
        setError(toUserError(err));
        setFetchStatus('error');
      });

    return () => lease.cancel();
  }, [enabled, guest, nonce, teamRequests]);

  useEffect(() => {
    if (!teamId || !loadProjects) return;

    const lease = projectRequests.begin();

    teamsRepository
      .listProjects(teamId)
      .then((items) => {
        if (!lease.isCurrent()) return;
        setLoaded({ teamId, items });
      })
      .catch(() => {
        if (!lease.isCurrent()) return;
        setLoaded({ teamId, items: [] });
      });

    return () => lease.cancel();
  }, [teamId, loadProjects, nonce, projectRequests]);

  const refreshTeam = useCallback(() => setNonce((n) => n + 1), []);

  const reload = useCallback(() => {
    setNonce((n) => n + 1);
    refreshWorkspaces();
  }, [refreshWorkspaces]);

  return {
    team,
    projects: loaded && loaded.teamId === teamId ? loaded.items : [],
    status: guest || !enabled ? 'idle' : fetchStatus,
    error,
    reload,
    refreshTeam,
    qaChecklistsEnabled,
    capabilitiesKnown: capabilitiesStatus !== 'loading',
  };
}
