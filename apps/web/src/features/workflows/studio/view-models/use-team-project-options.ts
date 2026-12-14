'use client';

import { useCallback, useEffect, useState } from 'react';

import { projectFoldersRepository } from '@/features/teams/project-folders/data';

import {
  projectChoiceOptions,
  type ProjectChoiceOption,
} from '../model/create-target-rules';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type TeamProjectOptionsStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface TeamProjectOptions {
  status: TeamProjectOptionsStatus;
  options: ProjectChoiceOption[];
  retry: () => void;
}

interface Loaded<T> {
  groupId: string;
  value: T;
}

export function useTeamProjectOptions(options: {
  groupId: string | null;
  enabled: boolean;
  featureRuleOn: boolean;
}): TeamProjectOptions {
  const { groupId, enabled, featureRuleOn } = options;
  const [loaded, setLoaded] = useState<Loaded<ProjectChoiceOption[]> | null>(
    null,
  );
  const [failed, setFailed] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    if (!enabled || !groupId) return;
    const lease = requests.begin();
    projectFoldersRepository
      .list(groupId)
      .then((snapshot) => {
        if (!lease.isCurrent()) return;
        setLoaded({
          groupId,
          value: projectChoiceOptions(snapshot.folders, featureRuleOn),
        });
        setFailed(null);
      })
      .catch(() => {
        if (lease.isCurrent()) setFailed(groupId);
      });
  }, [enabled, featureRuleOn, groupId, nonce, requests]);

  const retry = useCallback(() => {
    setFailed(null);
    setNonce((n) => n + 1);
  }, []);

  if (!enabled || !groupId) return { status: 'idle', options: [], retry };
  if (loaded && loaded.groupId === groupId)
    return { status: 'ready', options: loaded.value, retry };
  return {
    status: failed === groupId ? 'error' : 'loading',
    options: [],
    retry,
  };
}
