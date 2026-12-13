import type {
  ProjectMyQaItemsWire,
  ProjectQaCurrentRunWire,
  ProjectQaRunWire,
  QaProjectReportWire,
} from '@/shared/api/contracts';
import { request, requestBlob, requestText } from '@/shared/api/request';

import { normalizeProjectReport } from '../model/project-report-rules';
import { XLSX_TYPE } from '../model/qa-report-rules';
import type { QaProjectReport } from '../model/project-report-types';
import { normalizeProjectDispatch } from '../model/project-run-automation-rules';
import {
  normalizeProjectMyItems,
  normalizeProjectRun,
  normalizeProjectRunCurrent,
} from '../model/project-run-rules';
import type {
  ProjectDispatchResult,
  ProjectMyItems,
  ProjectQaRun,
  ProjectRunCurrent,
  PoAcceptanceInput,
  SetVerificationInput,
} from '../model/project-run-types';
import type { QaSignoffInput } from '../model/qa-run-types';
import type { SetTestCaseResultInput } from '../model/test-case-types';

const enc = encodeURIComponent;

function runsPath(deliveryProjectId: string): string {
  return `/delivery-projects/${enc(deliveryProjectId)}/qa-runs`;
}

function runPath(deliveryProjectId: string, runId: string): string {
  return `${runsPath(deliveryProjectId)}/${enc(runId)}`;
}

function post(body?: unknown): RequestInit {
  return body === undefined
    ? { method: 'POST' }
    : { method: 'POST', body: JSON.stringify(body) };
}

async function runReply(
  path: string,
  init: RequestInit,
): Promise<ProjectQaRun> {
  return normalizeProjectRun(await request<ProjectQaRunWire>(path, init));
}

export interface ProjectRunStart {
  created: boolean;
  run: ProjectQaRun;
}

export const projectQaRunsRepository = {
  async current(deliveryProjectId: string): Promise<ProjectRunCurrent> {
    return normalizeProjectRunCurrent(
      await request<ProjectQaCurrentRunWire>(
        `${runsPath(deliveryProjectId)}/current`,
      ),
    );
  },

  async start(deliveryProjectId: string): Promise<ProjectRunStart> {
    const reply = await request<{ created: boolean; run: ProjectQaRunWire }>(
      runsPath(deliveryProjectId),
      post(),
    );
    return { created: reply.created, run: normalizeProjectRun(reply.run) };
  },

  async get(deliveryProjectId: string, runId: string): Promise<ProjectQaRun> {
    return normalizeProjectRun(
      await request<ProjectQaRunWire>(runPath(deliveryProjectId, runId)),
    );
  },

  async setVerification(
    deliveryProjectId: string,
    runId: string,
    itemId: string,
    input: SetVerificationInput,
  ): Promise<ProjectQaRun> {
    return runReply(
      `${runPath(deliveryProjectId, runId)}/items/${enc(itemId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
  },

  async setTestCaseResult(
    deliveryProjectId: string,
    runId: string,
    itemId: string,
    testCaseId: string,
    input: SetTestCaseResultInput,
  ): Promise<ProjectQaRun> {
    return runReply(
      `${runPath(deliveryProjectId, runId)}/items/${enc(itemId)}/test-cases/${enc(testCaseId)}`,
      { method: 'PATCH', body: JSON.stringify(input) },
    );
  },

  async signoff(
    deliveryProjectId: string,
    runId: string,
    input: QaSignoffInput,
  ): Promise<ProjectQaRun> {
    return runReply(
      `${runPath(deliveryProjectId, runId)}/signoff`,
      post(input),
    );
  },

  async reopen(
    deliveryProjectId: string,
    runId: string,
  ): Promise<ProjectQaRun> {
    return runReply(`${runPath(deliveryProjectId, runId)}/reopen`, post());
  },

  async acceptItem(
    deliveryProjectId: string,
    runId: string,
    itemId: string,
    input: PoAcceptanceInput,
  ): Promise<ProjectQaRun> {
    return runReply(
      `${runPath(deliveryProjectId, runId)}/items/${enc(itemId)}/acceptance`,
      { method: 'PATCH', body: JSON.stringify(input) },
    );
  },

  async dispatchAutomation(
    deliveryProjectId: string,
    runId: string,
    projectId?: string,
  ): Promise<ProjectDispatchResult> {
    const raw = await request<unknown>(
      `${runPath(deliveryProjectId, runId)}/automation/dispatch`,
      post(projectId ? { projectId } : undefined),
    );
    return normalizeProjectDispatch(raw);
  },

  reportBody(
    deliveryProjectId: string,
    runId: string,
  ): Promise<QaProjectReportWire> {
    return request<QaProjectReportWire>(
      `${runPath(deliveryProjectId, runId)}/report?format=json`,
    );
  },

  async report(
    deliveryProjectId: string,
    runId: string,
  ): Promise<QaProjectReport> {
    return normalizeProjectReport(
      await projectQaRunsRepository.reportBody(deliveryProjectId, runId),
    );
  },

  reportMarkdown(deliveryProjectId: string, runId: string): Promise<string> {
    return requestText(
      `${runPath(deliveryProjectId, runId)}/report?format=md`,
      {
        headers: { Accept: 'text/markdown' },
      },
    );
  },

  reportExcel(deliveryProjectId: string, runId: string): Promise<Blob> {
    return requestBlob(
      `${runPath(deliveryProjectId, runId)}/report?format=xlsx`,
      {
        headers: { Accept: XLSX_TYPE },
      },
    );
  },

  async myItems(deliveryProjectId: string): Promise<ProjectMyItems> {
    return normalizeProjectMyItems(
      await request<ProjectMyQaItemsWire>(
        `/delivery-projects/${enc(deliveryProjectId)}/qa/my-items`,
      ),
    );
  },
};
