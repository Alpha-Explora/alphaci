import {
  exportErrorMessage,
  formatReportDate,
  percentFloor,
  previousSignoffs,
  reportErrorCopy,
  reportSeverityLabel,
  reportVerdictLabel,
  reportVerdictTone,
  sanitizeFilenamePart,
  summaryBreakdown,
} from '../../../../../src/features/checklists/model/qa-report-rules';
import { itemStatusLabel } from '../../../../../src/features/checklists/model/qa-run-rules';
import {
  targetPersonaLabel,
  verificationTypeLabel,
} from '../../../../../src/features/checklists/model/checklist-rules';
import { apiError } from '../checklist-fixtures';
import { frozenReport } from '../qa-report-fixtures';

describe('report labels', () => {
  it('names every status, persona, verification type and severity as the report prints them', () => {
    expect(
      (
        [
          'pending',
          'in_progress',
          'passed',
          'failed',
          'blocked',
          'returned_to_dev',
        ] as const
      ).map(itemStatusLabel),
    ).toEqual([
      'Pending',
      'In progress',
      'Passed',
      'Failed',
      'Blocked',
      'Returned to dev',
    ]);
    expect(
      (['developer', 'qa', 'all'] as const).map(targetPersonaLabel),
    ).toEqual(['Developer', 'QA Team', 'Everyone']);
    expect(
      (['manual', 'playwright', 'unit_test', 'bruno'] as const).map(
        verificationTypeLabel,
      ),
    ).toEqual(['Manual check', 'Playwright E2E', 'Unit test', 'Bruno API']);
    expect(
      (['blocker', 'major', 'minor', null] as const).map(reportSeverityLabel),
    ).toEqual(['Blocker', 'Major', 'Minor', 'Unrated']);
  });

  it('labels verdicts, including a run nobody signed', () => {
    expect(reportVerdictLabel('APPROVED')).toBe('Approved');
    expect(reportVerdictLabel('REJECTED')).toBe('Rejected');
    expect(reportVerdictLabel('CONDITIONAL')).toBe('Conditional');
    expect(reportVerdictLabel(null)).toBe('Not signed off');
    expect(reportVerdictTone('APPROVED')).toBe('success');
    expect(reportVerdictTone('CONDITIONAL')).toBe('warning');
    expect(reportVerdictTone('REJECTED')).toBe('danger');
    expect(reportVerdictTone(null)).toBe('neutral');
  });
});

describe('formatReportDate', () => {
  it('prints ISO order with the zone', () => {
    expect(formatReportDate('2026-09-25T06:30:00.000Z', 'UTC')).toBe(
      '2026-09-25 06:30 UTC',
    );
    expect(formatReportDate('2026-09-25T20:05:00.000Z', 'Asia/Manila')).toBe(
      '2026-09-26 04:05 GMT+8',
    );
  });

  it('uses a dash for a missing or unreadable date', () => {
    expect(formatReportDate(null)).toBe('—');
    expect(formatReportDate('not a date')).toBe('—');
  });
});

describe('percentFloor and completion', () => {
  it('rounds down, so 100% means every item passed', () => {
    expect(percentFloor(3, 5)).toBe(60);
    expect(percentFloor(2, 3)).toBe(66);
    expect(percentFloor(199, 200)).toBe(99);
    expect(percentFloor(5, 5)).toBe(100);
  });

  it('uses integer arithmetic (29/100 is 29, not 28)', () => {
    expect(percentFloor(29, 100)).toBe(29);
    expect(percentFloor(57, 100)).toBe(57);
  });

  it('is 0 for empty or invalid input and never above 100', () => {
    expect(percentFloor(0, 0)).toBe(0);
    expect(percentFloor(1, 0)).toBe(0);
    expect(percentFloor(-1, 4)).toBe(0);
    expect(percentFloor(Number.NaN, 4)).toBe(0);
    expect(percentFloor(6, 5)).toBe(100);
  });

  it('breaks the summary down in bar order, dropping zero counts', () => {
    expect(summaryBreakdown(frozenReport().summary)).toEqual([
      { status: 'passed', count: 3 },
      { status: 'failed', count: 1 },
      { status: 'blocked', count: 1 },
    ]);
  });
});

describe('items and sign-offs', () => {
  it('keeps only superseded sign-offs, oldest first (matches the backend Markdown)', () => {
    const history = frozenReport().signoffHistory;
    const older = {
      ...history[0],
      signedAt: '2026-09-20T00:00:00.000Z',
      verdict: 'APPROVED' as const,
    };
    const previous = previousSignoffs([older, ...history]);
    expect(previous.map((entry) => entry.verdict)).toEqual([
      'APPROVED',
      'REJECTED',
    ]);
  });
});

describe('file names and links', () => {
  it('sanitises a file-name segment to [A-Za-z0-9._-]', () => {
    expect(sanitizeFilenamePart('tone/orders-api')).toBe('tone-orders-api');
    expect(sanitizeFilenamePart('feat/checkout v2 ✓')).toBe('feat-checkout-v2');
    expect(sanitizeFilenamePart('../../etc/passwd')).toBe('etc-passwd');
    expect(sanitizeFilenamePart('release_1.2')).toBe('release_1.2');
    expect(sanitizeFilenamePart('--rm -rf')).toBe('rm-rf');
    expect(sanitizeFilenamePart('')).toBe('unknown');
    expect(sanitizeFilenamePart(null)).toBe('unknown');
    expect(sanitizeFilenamePart('///')).toBe('unknown');
  });
});

describe('error copy', () => {
  it('explains a missing report, an expired session and anything else', () => {
    expect(reportErrorCopy(apiError(404))).toEqual(
      expect.objectContaining({
        title: 'This report is not available',
        signIn: false,
      }),
    );
    expect(reportErrorCopy(apiError(401)).signIn).toBe(true);
    expect(reportErrorCopy(new Error('boom')).title).toBe(
      'The report did not load',
    );
  });

  it('phrases export failures for the action that failed', () => {
    expect(exportErrorMessage('copy-clipboard', new Error('denied'))).toMatch(
      /blocked clipboard access/,
    );
    expect(exportErrorMessage('copy-fetch', apiError(500))).toMatch(
      /could not be fetched/,
    );
    expect(exportErrorMessage('download', apiError(500))).toMatch(
      /could not be downloaded/,
    );
    expect(exportErrorMessage('download', apiError(404))).toMatch(
      /not available/,
    );
  });
});
