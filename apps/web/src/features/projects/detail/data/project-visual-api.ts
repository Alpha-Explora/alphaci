import { getApiBaseUrl, request, requestBlob } from '@/shared/api/request';

import type {
  VisualApproveInput,
  VisualApproveResponse,
  VisualBranch,
  VisualChecksResponse,
} from '../model/visual-check-types';

const enc = encodeURIComponent;

const visualUrl = (projectId: string) =>
  `/projects/${enc(projectId)}/workspace/visual`;

export function getProjectVisualChecks(
  projectId: string,
  branch: VisualBranch,
  runId: number | null,
) {
  const query = new URLSearchParams({ branch });
  if (runId !== null) query.set('runId', String(runId));
  return request<VisualChecksResponse>(
    `${visualUrl(projectId)}?${query.toString()}`,
  );
}

export function approveProjectVisualChecks(
  projectId: string,
  input: VisualApproveInput,
) {
  return request<VisualApproveResponse>(`${visualUrl(projectId)}/approve`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function getVisualImageBlob(url: string): Promise<Blob> {
  const base = getApiBaseUrl().replace(/\/+$/, '');
  if (!url.startsWith(`${base}/`))
    return Promise.reject(new Error('Not an API image URL.'));
  return requestBlob(url.slice(base.length));
}
