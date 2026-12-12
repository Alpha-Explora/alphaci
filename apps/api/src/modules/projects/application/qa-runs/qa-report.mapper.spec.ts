import type { QaRunSignoffRow } from '../../infrastructure/qa-runs.repository';
import type {
  QaRunItem,
  QaRunSummaryCounts,
  QaSignoff,
} from './qa-runs.contracts';
import {
  buildQaReportDefects,
  buildQaReportSummary,
  toSignoffHistoryEntry,
} from './qa-report.mapper';

const item = (overrides: Partial<QaRunItem> = {}): QaRunItem => ({
  id: 'item-1',
  runId: 'run-1',
  position: 0,
  title: 'Smoke test login',
  description: null,
  targetPersona: 'all',
  verificationType: 'manual',
  testIdentifier: null,
  status: 'pending',
  notes: null,
  defectSeverity: null,
  reproductionSteps: null,
  fixRequest: null,
  verifiedBy: null,
  verifiedAt: null,
  rowVersion: 1,
  canUpdate: true,
  previous: null,
  automated: null,
  ...overrides,
});

function summaryFor(items: readonly QaRunItem[]) {
  const byStatus = {
    pending: 0,
    in_progress: 0,
    passed: 0,
    failed: 0,
    blocked: 0,
    returned_to_dev: 0,
  };
  let blockers = 0;
  for (const it of items) {
    byStatus[it.status] += 1;
    if (
      (it.status === 'failed' ||
        it.status === 'blocked' ||
        it.status === 'returned_to_dev') &&
      it.defectSeverity === 'blocker'
    ) {
      blockers += 1;
    }
  }
  const openDefects =
    byStatus.failed + byStatus.blocked + byStatus.returned_to_dev;
  return { total: items.length, byStatus, openDefects, blockers };
}

interface ReportRun {
  items: QaRunItem[];
  summary: QaRunSummaryCounts;
  signoff: QaSignoff | null;
}

const run = (overrides: Partial<ReportRun> = {}): ReportRun => {
  const items = overrides.items ?? [item()];
  return { summary: summaryFor(items), signoff: null, items, ...overrides };
};

const signoffRow = (
  overrides: Partial<QaRunSignoffRow> = {},
): QaRunSignoffRow => ({
  id: 'signoff-1',
  run_id: 'run-1',
  verdict: 'REJECTED',
  summary: 'Did not pass',
  conditions: null,
  signed_by: 'qa-1',
  signed_by_login: 'qa-login',
  signed_at: '2026-09-25T01:00:00.000Z',
  report_json: {},
  superseded_at: '2026-09-25T02:00:00.000Z',
  superseded_by: 'lead-1',
  superseded_by_login: 'lead-login',
  ...overrides,
});

describe('buildQaReportSummary', () => {
  it('derives every count from run.summary, not a second pass over items', () => {
    const items = [
      item({ id: 'a', status: 'passed' }),
      item({ id: 'b', status: 'passed' }),
      item({ id: 'c', status: 'failed', defectSeverity: 'major' }),
      item({ id: 'd', status: 'pending' }),
    ];
    const summary = buildQaReportSummary(
      run({
        items,
        signoff: {
          id: 's',
          verdict: 'REJECTED',
          summary: null,
          conditions: null,
          signedBy: { id: 'x', login: 'x' },
          signedAt: '2026-09-25T00:00:00.000Z',
        },
      }),
    );

    expect(summary.totalItems).toBe(4);
    expect(summary.passed).toBe(2);
    expect(summary.failed).toBe(1);
    expect(summary.blocked).toBe(0);
    expect(summary.returnedToDev).toBe(0);
    expect(summary.pending).toBe(1);
    expect(summary.inProgress).toBe(0);
    expect(summary.openDefects).toBe(1);
    expect(summary.blockers).toBe(0);
    expect(summary.verdict).toBe('REJECTED');
  });

  it('rounds completionRate to 4 decimals', () => {
    const items = [
      item({ id: 'a', status: 'passed' }),
      item({ id: 'b', status: 'passed' }),
      item({ id: 'c', status: 'pending' }),
    ];
    const summary = buildQaReportSummary(run({ items }));
    expect(summary.completionRate).toBe(0.6667);
  });

  it('is 0 (not NaN) when there are no items', () => {
    const summary = buildQaReportSummary(run({ items: [] }));
    expect(summary.completionRate).toBe(0);
    expect(summary.totalItems).toBe(0);
  });

  it('verdict is null on an open run with no signoff', () => {
    const summary = buildQaReportSummary(run({ signoff: null }));
    expect(summary.verdict).toBeNull();
  });
});

describe('buildQaReportDefects', () => {
  it('includes only failed/blocked/returned_to_dev items', () => {
    const items = [
      item({ id: 'a', status: 'passed' }),
      item({ id: 'b', status: 'pending' }),
      item({ id: 'c', status: 'failed', defectSeverity: 'minor' }),
      item({ id: 'd', status: 'blocked', defectSeverity: 'blocker' }),
      item({ id: 'e', status: 'returned_to_dev', defectSeverity: 'major' }),
      item({ id: 'f', status: 'in_progress' }),
    ];
    const defects = buildQaReportDefects(run({ items }));
    expect(defects.map((d) => d.status)).toEqual([
      'blocked',
      'returned_to_dev',
      'failed',
    ]);
  });

  it('orders by severity (blocker > major > minor > unrated), then position', () => {
    const items = [
      item({
        id: 'a',
        position: 0,
        title: 'minor-at-0',
        status: 'failed',
        defectSeverity: 'minor',
      }),
      item({
        id: 'b',
        position: 1,
        title: 'blocker-at-1',
        status: 'failed',
        defectSeverity: 'blocker',
      }),
      item({
        id: 'c',
        position: 2,
        title: 'major-at-2',
        status: 'blocked',
        defectSeverity: 'major',
      }),
      item({
        id: 'd',
        position: 3,
        title: 'blocker-at-3',
        status: 'blocked',
        defectSeverity: 'blocker',
      }),
    ];
    const defects = buildQaReportDefects(run({ items }));
    expect(defects.map((d) => d.title)).toEqual([
      'blocker-at-1',
      'blocker-at-3',
      'major-at-2',
      'minor-at-0',
    ]);
  });

  it('places a null (unrated) severity after every rated one, tie-broken by position', () => {
    const items = [
      item({
        id: 'a',
        position: 5,
        title: 'unrated-at-5',
        status: 'blocked',
        defectSeverity: null,
      }),
      item({
        id: 'b',
        position: 1,
        title: 'unrated-at-1',
        status: 'blocked',
        defectSeverity: null,
      }),
      item({
        id: 'c',
        position: 9,
        title: 'minor-at-9',
        status: 'failed',
        defectSeverity: 'minor',
      }),
    ];
    const defects = buildQaReportDefects(run({ items }));
    expect(defects.map((d) => d.title)).toEqual([
      'minor-at-9',
      'unrated-at-1',
      'unrated-at-5',
    ]);
  });

  it('carries fixRequest through unchanged (as in QaRunItem)', () => {
    const fixRequest = {
      requestedAt: '2026-09-24T00:00:00.000Z',
      requestedBy: { id: 'dev-1', login: 'dev' },
      note: 'Patched the race condition.',
    };
    const items = [
      item({ status: 'failed', defectSeverity: 'major', fixRequest }),
    ];
    const defects = buildQaReportDefects(run({ items }));
    expect(defects[0]?.fixRequest).toEqual(fixRequest);
  });
});

describe('toSignoffHistoryEntry', () => {
  it('resolves supersededBy with a login when one is stored', () => {
    const entry = toSignoffHistoryEntry(signoffRow());
    expect(entry.supersededBy).toEqual({ id: 'lead-1', login: 'lead-login' });
    expect(entry.signedBy).toEqual({ id: 'qa-1', login: 'qa-login' });
    expect(entry.supersededAt).toBe('2026-09-25T02:00:00.000Z');
  });

  it('falls back to { id, login: null } for a pre-migration row with no login', () => {
    const entry = toSignoffHistoryEntry(
      signoffRow({ superseded_by: 'lead-1', superseded_by_login: null }),
    );
    expect(entry.supersededBy).toEqual({ id: 'lead-1', login: null });
  });
});
