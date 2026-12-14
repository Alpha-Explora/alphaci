'use client';

import { useState } from 'react';

import {
  groupOffsets,
  groupRunItems,
  initialExpandedGroups,
  itemMatchesRunFilter,
  runFilterCounts,
  visibleRunFilters,
  type RunFilter,
} from '../../model/project-run-rules';
import type {
  ProjectQaRun,
  ProjectQaRunItem,
  ProjectRunGroup,
} from '../../model/project-run-types';

export interface ProjectRunListGroup extends ProjectRunGroup {
  offset: number;
  shown: ProjectQaRunItem[];
  expanded: boolean;
}

export type ProjectRunListStatus = 'ready' | 'empty';

export interface ProjectRunListViewModel {
  status: ProjectRunListStatus;
  filter: RunFilter;
  filters: RunFilter[];
  counts: Record<RunFilter, number>;
  setFilter: (filter: RunFilter) => void;
  groups: ProjectRunListGroup[];
  toggleGroup: (key: string) => void;
}

export function useProjectRunListViewModel(
  run: ProjectQaRun,
): ProjectRunListViewModel {
  const all = groupRunItems(run.items);
  const [filter, setFilter] = useState<RunFilter>('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() =>
    initialExpandedGroups(all),
  );

  const counts = runFilterCounts(run.items);
  const offsets = groupOffsets(all);
  const groups = all
    .map((group, index) => ({
      ...group,
      offset: offsets[index],
      shown: group.items.filter((item) => itemMatchesRunFilter(item, filter)),
      expanded: filter !== 'all' || (expanded[group.key] ?? true),
    }))
    .filter((group) => filter === 'all' || group.shown.length > 0);

  return {
    status: groups.length === 0 ? 'empty' : 'ready',
    filter,
    filters: visibleRunFilters(counts, filter),
    counts,
    setFilter,
    groups,
    toggleGroup: (key) =>
      setExpanded((current) => ({
        ...current,
        [key]: !(current[key] ?? true),
      })),
  };
}
