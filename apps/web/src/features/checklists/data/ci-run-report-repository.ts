import { request, requestText } from '@/shared/api/request';

import {
  ciRunReportQuery,
  normalizeCiRunReport,
} from '../model/ci-run-report-rules';
import type { CiRunReport, CiRunReportRef } from '../model/ci-run-report-types';

export const ciRunReportRepository = {
  reportBody(ref: CiRunReportRef): Promise<unknown> {
    return request<unknown>(
      `/ci/runs/report?${ciRunReportQuery(ref, { format: 'json' })}`,
    );
  },

  async report(ref: CiRunReportRef): Promise<CiRunReport> {
    const report = normalizeCiRunReport(
      await ciRunReportRepository.reportBody(ref),
    );
    if (!report) throw new Error('The server did not return the CI report.');
    return report;
  },

  reportMarkdown(ref: CiRunReportRef): Promise<string> {
    return requestText(
      `/ci/runs/report?${ciRunReportQuery(ref, { format: 'md' })}`,
      {
        headers: { Accept: 'text/markdown' },
      },
    );
  },
};
