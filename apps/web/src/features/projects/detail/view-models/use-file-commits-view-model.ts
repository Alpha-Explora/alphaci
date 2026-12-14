'use client';

import { useEffect, useState } from 'react';

import {
  getProjectFileCommits,
  type RepoFileCommits,
  type RepoPathCommit,
} from '../data/project-workspace-api';
import type { ProjectStatus } from '../../model/projects-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type { RepoFileCommits, RepoPathCommit };

export interface FileCommitsViewModel {
  status: ProjectStatus | 'idle';
  commits: RepoFileCommits | null;
}

export function useFileCommitsViewModel(input: {
  projectId: string;
  path: string;
  ref: string | null;
}): FileCommitsViewModel {
  const { projectId, path, ref } = input;
  const key = ref === null ? null : `${ref}\u0000${path}`;
  const [answer, setAnswer] = useState<{
    key: string;
    commits: RepoFileCommits | null;
  } | null>(null);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    if (ref === null || key === null) return;
    const lease = requests.begin();
    getProjectFileCommits(projectId, { path, ref })
      .then((commits) => {
        if (lease.isCurrent()) setAnswer({ key, commits });
      })
      .catch(() => {
        if (lease.isCurrent()) setAnswer({ key, commits: null });
      });
  }, [projectId, path, ref, key, requests]);

  if (key === null) return { status: 'idle', commits: null };
  if (answer?.key !== key) return { status: 'loading', commits: null };
  return answer.commits
    ? { status: 'ready', commits: answer.commits }
    : { status: 'error', commits: null };
}
