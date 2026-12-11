import { request } from '@/shared/api/request';

import type {
  BrowserTestsAdded,
  BrowserTestsStatus,
} from '../model/browser-test-rules';

const browserTestsUrl = (projectId: string) =>
  `/projects/${encodeURIComponent(projectId)}/workspace/browser-tests`;

export function getProjectBrowserTests(projectId: string) {
  return request<BrowserTestsStatus>(browserTestsUrl(projectId));
}

export function addProjectBrowserTests(projectId: string) {
  return request<BrowserTestsAdded>(browserTestsUrl(projectId), {
    method: 'POST',
  });
}
