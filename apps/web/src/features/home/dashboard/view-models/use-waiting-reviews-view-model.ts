'use client';

import { useEffect, useState } from 'react';

import type { WaitingPullRequestsResponse } from '@/shared/api/contracts';

import { getWaitingReviews } from '../../data/waiting-reviews-api';

const NONE: WaitingPullRequestsResponse = { items: [], incomplete: false };

export function useWaitingReviewsViewModel(
  workspaceId: string | null,
  refreshKey: number,
): WaitingPullRequestsResponse {
  const [loaded, setLoaded] = useState<{
    workspaceId: string;
    reviews: WaitingPullRequestsResponse;
  } | null>(null);

  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    getWaitingReviews(workspaceId).then(
      (reviews) => {
        if (active) setLoaded({ workspaceId, reviews });
      },
      () => {
        if (active) setLoaded({ workspaceId, reviews: NONE });
      },
    );
    return () => {
      active = false;
    };
  }, [workspaceId, refreshKey]);

  return loaded?.workspaceId === workspaceId ? loaded.reviews : NONE;
}
