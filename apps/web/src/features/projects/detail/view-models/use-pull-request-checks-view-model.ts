'use client';

import { useId, useState } from 'react';

import {
  checksStartExpanded,
  groupPullRequestChecks,
  stagePills,
  summarizePullRequestChecks,
  type CheckGroup,
  type ChecksSummary,
  type StagePill,
} from '../model/pull-request-check-rules';
import type { PullRequestCheck } from './use-pull-request-review-view-model';

export interface PullRequestChecksViewModel {
  listId: string;
  summary: ChecksSummary;
  stages: StagePill[];
  groups: CheckGroup<PullRequestCheck>[];
  expanded: boolean;
  toggle: () => void;
}

export function usePullRequestChecksViewModel(
  checks: readonly PullRequestCheck[],
): PullRequestChecksViewModel {
  const listId = useId();
  const [chosen, setChosen] = useState<boolean | undefined>(undefined);
  const summary = summarizePullRequestChecks(checks);
  const groups = groupPullRequestChecks(checks);
  const expanded =
    groups.length > 0 && (chosen ?? checksStartExpanded(summary));
  return {
    listId,
    summary,
    stages: stagePills(checks),
    groups,
    expanded,
    toggle: () => setChosen(!expanded),
  };
}
