import { request, requestBlob, requestText } from '@/shared/api/request';

import type {
  CreateQaRunInput,
  QaCurrentRunResponse,
  QaReturnedItemsResponse,
  QaRun,
  QaRunListResponse,
  QaSignoffInput,
  UpdateQaRunItemInput,
} from '../model/qa-run-types';
import type { QaReport } from '../model/qa-report-types';
import { XLSX_TYPE } from '../model/qa-report-rules';
import type { QaAutomationDispatchWire } from '../model/qa-automation-types';
import type {
  QaPromotionMergeWire,
  QaPromotionStatusWire,
} from '../model/qa-promotion-types';

function id(value: string): string {
  return encodeURIComponent(value);
}

function runsPath(projectId: string): string {
  return `/projects/${id(projectId)}/qa-runs`;
}

function runPath(projectId: string, runId: string): string {
  return `${runsPath(projectId)}/${id(runId)}`;
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

function post(body?: unknown): RequestInit {
  return body === undefined
    ? { method: 'POST' }
    : { method: 'POST', body: JSON.stringify(body) };
}

export const qaRunsRepository = {
  list(
    projectId: string,
    filters: { branch?: string; checklistId?: string; limit?: number } = {},
  ): Promise<QaRunListResponse> {
    return request<QaRunListResponse>(
      `${runsPath(projectId)}${query(filters)}`,
    );
  },

  current(
    projectId: string,
    filters: { branch: string; checklistId: string },
  ): Promise<QaCurrentRunResponse> {
    return request<QaCurrentRunResponse>(
      `${runsPath(projectId)}/current${query(filters)}`,
    );
  },

  create(projectId: string, input: CreateQaRunInput): Promise<QaRun> {
    const body: CreateQaRunInput = {
      checklistId: input.checklistId,
      branch: input.branch,
    };
    return request<QaRun>(runsPath(projectId), post(body));
  },

  get(projectId: string, runId: string): Promise<QaRun> {
    return request<QaRun>(runPath(projectId, runId));
  },

  updateItem(
    projectId: string,
    runId: string,
    itemId: string,
    input: UpdateQaRunItemInput,
  ): Promise<QaRun> {
    return request<QaRun>(`${runPath(projectId, runId)}/items/${id(itemId)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  requestRetest(
    projectId: string,
    runId: string,
    itemId: string,
    note: string | null,
  ): Promise<QaRun> {
    return request<QaRun>(
      `${runPath(projectId, runId)}/items/${id(itemId)}/request-retest`,
      post(note ? { note } : {}),
    );
  },

  signoff(
    projectId: string,
    runId: string,
    input: QaSignoffInput,
  ): Promise<QaRun> {
    return request<QaRun>(`${runPath(projectId, runId)}/signoff`, post(input));
  },

  reopen(projectId: string, runId: string): Promise<QaRun> {
    return request<QaRun>(`${runPath(projectId, runId)}/reopen`, post());
  },

  report(projectId: string, runId: string): Promise<QaReport> {
    return request<QaReport>(
      `${runPath(projectId, runId)}/report${query({ format: 'json' })}`,
    );
  },

  reportMarkdown(projectId: string, runId: string): Promise<string> {
    return requestText(
      `${runPath(projectId, runId)}/report${query({ format: 'md' })}`,
      {
        headers: { Accept: 'text/markdown' },
      },
    );
  },

  reportExcel(projectId: string, runId: string): Promise<Blob> {
    return requestBlob(
      `${runPath(projectId, runId)}/report${query({ format: 'xlsx' })}`,
      {
        headers: { Accept: XLSX_TYPE },
      },
    );
  },

  dispatchAutomation(
    projectId: string,
    runId: string,
  ): Promise<QaAutomationDispatchWire> {
    return request<QaAutomationDispatchWire>(
      `${runPath(projectId, runId)}/automation/dispatch`,
      post(),
    );
  },

  returnedItems(projectId: string): Promise<QaReturnedItemsResponse> {
    return request<QaReturnedItemsResponse>(
      `/projects/${id(projectId)}/qa-returned-items`,
    );
  },

  myItems(projectId: string): Promise<unknown> {
    return request<unknown>(`/projects/${id(projectId)}/qa-my-items`);
  },

  promotion(projectId: string): Promise<QaPromotionStatusWire> {
    return request<QaPromotionStatusWire>(
      `/projects/${id(projectId)}/qa/promotion`,
    );
  },

  mergePromotion(
    projectId: string,
    overrideReason?: string,
  ): Promise<QaPromotionMergeWire> {
    return request<QaPromotionMergeWire>(
      `/projects/${id(projectId)}/qa/promotion/merge`,
      post(overrideReason === undefined ? undefined : { overrideReason }),
    );
  },
};
