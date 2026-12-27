import type { WaitingPullRequestsResponse } from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

export function getWaitingReviews(
  workspaceId: string,
): Promise<WaitingPullRequestsResponse> {
  return request<WaitingPullRequestsResponse>(
    `/pull-request-reviews/waiting?workspaceId=${encodeURIComponent(workspaceId)}`,
  );
}
