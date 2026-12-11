'use client';

import { useMemo, useState } from 'react';

import { useApiResource } from '@/features/groups';

import { groupsRepository } from '../../data/groups-repository';
import type {
  GroupActivityItem,
  GroupActivityQuery,
  GroupActivityResponse,
} from '../../model/groups-types';

export interface GroupActivityViewModel {
  filters: GroupActivityQuery;
  setFilters: (filters: GroupActivityQuery) => void;
  items: GroupActivityItem[];
  status: ReturnType<typeof useApiResource<GroupActivityResponse>>['state'];
  reload: () => void;
  cursor: string | null;
  loadingMore: boolean;
  loadMore: () => Promise<void>;
}

interface LaterPages {
  firstPage: GroupActivityResponse | null;
  items: GroupActivityItem[];
  cursor: string | null;
}

export function useGroupActivityViewModel(
  groupId: string,
): GroupActivityViewModel {
  const [filters, setFilters] = useState<GroupActivityQuery>({});
  const [laterPages, setLaterPages] = useState<LaterPages | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const filtersKey = JSON.stringify(filters);

  const { data, state, reload } = useApiResource<GroupActivityResponse>(
    () => groupsRepository.activity(groupId, filters),
    [groupId, filtersKey],
    { emptyWhen: (response) => response.items.length === 0 },
  );

  const later = laterPages?.firstPage === data ? laterPages : null;
  const cursor = later ? later.cursor : (data?.nextCursor ?? null);

  const items = useMemo(
    () => [...(data?.items ?? []), ...(later?.items ?? [])],
    [data, later],
  );

  async function loadMore() {
    if (!cursor) return;
    const firstPage = data;
    setLoadingMore(true);
    try {
      const next = await groupsRepository.activity(groupId, {
        ...filters,
        cursor,
      });
      setLaterPages((current) => ({
        firstPage,
        items: [
          ...(current?.firstPage === firstPage ? current.items : []),
          ...next.items,
        ],
        cursor: next.nextCursor,
      }));
    } finally {
      setLoadingMore(false);
    }
  }

  return {
    filters,
    setFilters,
    items,
    status: state,
    reload,
    cursor,
    loadingMore,
    loadMore,
  };
}
