import type {
  QaReportSignoffEntry,
  QaReportSummary,
} from '../../../../src/features/checklists/model/qa-report-types';

const ANA = { id: 'u-qa', login: 'ana-qa' };
const LEAD = { id: 'u-lead', login: 'tone-lead' };

export interface ReportFixture {
  summary: QaReportSummary;
  signoffHistory: QaReportSignoffEntry[];
}

export function frozenReport(): ReportFixture {
  return {
    summary: {
      totalItems: 5,
      passed: 3,
      failed: 1,
      blocked: 1,
      returnedToDev: 0,
      pending: 0,
      inProgress: 0,
      completionRate: 0.6,
      openDefects: 2,
      blockers: 0,
      verdict: 'CONDITIONAL',
    },
    signoffHistory: [
      {
        verdict: 'REJECTED',
        summary: 'Coupon broken.',
        conditions: null,
        signedBy: ANA,
        signedAt: '2026-09-24T10:00:00.000Z',
        supersededAt: '2026-09-24T12:00:00.000Z',
        supersededBy: LEAD,
      },
      {
        verdict: 'CONDITIONAL',
        summary: 'Checkout verified on desktop and phone.',
        conditions: 'Fix the coupon total in the next patch.',
        signedBy: LEAD,
        signedAt: '2026-09-25T06:30:00.000Z',
        supersededAt: null,
        supersededBy: null,
      },
    ],
  };
}
