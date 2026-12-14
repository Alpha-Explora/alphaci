'use client';

import { useEffect, useState } from 'react';

import type { WorkspaceMemberSummary } from '@/shared/api/contracts';

import { settingsRepository } from '../../data/settings-repository';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface WorkspaceMembersViewModel {
  status: 'loading' | 'ready' | 'error';
  members: WorkspaceMemberSummary[];
  error: string | null;
}

interface Loaded {
  workspaceId: string;
  members: WorkspaceMemberSummary[] | null;
  error: string | null;
}

export function useWorkspaceMembersViewModel(
  workspaceId: string,
): WorkspaceMembersViewModel {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    const lease = requests.begin();
    settingsRepository
      .workspaceMembers(workspaceId)
      .then((members) => {
        if (lease.isCurrent()) setLoaded({ workspaceId, members, error: null });
      })
      .catch(() => {
        if (lease.isCurrent()) {
          setLoaded({
            workspaceId,
            members: null,
            error: 'Workspace members are unavailable right now.',
          });
        }
      });
  }, [workspaceId, requests]);

  const current = loaded && loaded.workspaceId === workspaceId ? loaded : null;
  if (!current) return { status: 'loading', members: [], error: null };
  if (current.error)
    return { status: 'error', members: [], error: current.error };
  return { status: 'ready', members: current.members ?? [], error: null };
}
