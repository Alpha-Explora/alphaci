'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { type GroupSummary } from '@/features/groups';
import { getGroups } from '@/features/groups/data';
import { useWorkspaceSelection } from '@/features/workspace/selection';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

import {
  headerTeam,
  linkedProjectFolderId,
  nextNewProjectTeam,
  readProjectsDeepLink,
} from '../model/current-projects-rules';

export type CurrentProjectsStatus = 'loading' | 'ready' | 'error';

export const GROUPS_LOAD_ERROR = 'Could not load teams.';

interface GroupsResult {
  workspaceId: string | null;
  groups: GroupSummary[];
  failed: boolean;
}

function statusOf(
  loadingProjects: boolean,
  result: GroupsResult | null,
): CurrentProjectsStatus {
  if (loadingProjects || result === null) return 'loading';
  return result.failed ? 'error' : 'ready';
}

export function useCurrentProjectsViewModel(options: {
  loadingProjects: boolean;
}) {
  const { loadingProjects } = options;
  const [result, setResult] = useState<GroupsResult | null>(null);
  const [loadKey, setLoadKey] = useState(0);
  const requests = useLatestRequestSequence();

  const searchParams = useSearchParams();
  const { selectedWorkspaceId } = useWorkspaceSelection();
  const [link] = useState(() => readProjectsDeepLink(searchParams));

  useEffect(() => {
    const lease = requests.begin();
    getGroups()
      .then((items) => {
        if (!lease.isCurrent()) return;
        setResult({
          workspaceId: selectedWorkspaceId,
          groups: items,
          failed: false,
        });
      })
      .catch(() => {
        if (!lease.isCurrent()) return;
        setResult({
          workspaceId: selectedWorkspaceId,
          groups: [],
          failed: true,
        });
      });
    return () => lease.cancel();
  }, [loadKey, selectedWorkspaceId, requests]);

  const currentResult =
    result?.workspaceId === selectedWorkspaceId ? result : null;
  const groups = currentResult?.groups ?? null;

  const team = useMemo(
    () => headerTeam(groups ?? [], selectedWorkspaceId),
    [groups, selectedWorkspaceId],
  );

  const [newProjectTeam, setNewProjectTeam] = useState<
    string | null | undefined
  >(() => (link.opensNewProject ? undefined : null));
  const nextTeam = nextNewProjectTeam(newProjectTeam, team?.id ?? null);
  if (nextTeam !== newProjectTeam) setNewProjectTeam(nextTeam);

  function retry() {
    setResult(null);
    setLoadKey((key) => key + 1);
  }

  return {
    status: statusOf(loadingProjects, currentResult),
    team,
    linkedFolderId: team ? linkedProjectFolderId(link, team.id) : null,
    opensNewProject: team !== null && nextTeam === team.id,
    retry,
  };
}

export type CurrentProjectsViewModel = ReturnType<
  typeof useCurrentProjectsViewModel
>;
