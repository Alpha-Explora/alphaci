import type { WorkflowHistoryResponse } from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

export async function getWorkflowHistory(
  limit = 25,
): Promise<WorkflowHistoryResponse> {
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
  return request<WorkflowHistoryResponse>(
    `/workflows/history?limit=${safeLimit}`,
  );
}
