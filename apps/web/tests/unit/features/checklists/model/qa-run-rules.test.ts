import {
  defaultVerdict,
  itemDraftError,
  itemDraftFrom,
  itemStatusLabel,
  itemStatusTone,
  isStaleRunConflict,
  qaActionError,
  severityLabel,
  signoffBlockedReason,
  signoffEligibility,
  signoffError,
  signoffPayload,
  statusSegments,
  STALE_RUN_MESSAGE,
  verdictLabel,
} from '../../../../../src/features/checklists/model/qa-run-rules';
import { apiError } from '../checklist-fixtures';
import { qaRun, runItem } from '../qa-run-fixtures';

describe('labels', () => {
  it('names every status, severity and verdict as the product does', () => {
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
    expect((['blocker', 'major', 'minor'] as const).map(severityLabel)).toEqual(
      ['Blocker', 'Major', 'Minor'],
    );
    expect(
      (['APPROVED', 'REJECTED', 'CONDITIONAL'] as const).map(verdictLabel),
    ).toEqual(['Approved', 'Rejected', 'Conditional']);
  });

  it('maps statuses onto the semantic tones', () => {
    expect(itemStatusTone('passed')).toBe('success');
    expect(itemStatusTone('failed')).toBe('danger');
    expect(itemStatusTone('blocked')).toBe('danger');
    expect(itemStatusTone('returned_to_dev')).toBe('warning');
    expect(itemStatusTone('in_progress')).toBe('brand');
    expect(itemStatusTone('pending')).toBe('neutral');
  });
});

describe('item drafts', () => {
  it('requires a severity for Failed and Returned to dev, not for the rest', () => {
    const item = runItem(0);
    expect(itemDraftError(itemDraftFrom(item, 'failed'))).toBe(
      'Choose a severity before marking this item Failed.',
    );
    expect(itemDraftError(itemDraftFrom(item, 'returned_to_dev'))).toMatch(
      /Returned to dev/,
    );
    expect(
      itemDraftError({
        ...itemDraftFrom(item, 'failed'),
        defectSeverity: 'minor',
      }),
    ).toBeNull();
    expect(itemDraftError(itemDraftFrom(item, 'blocked'))).toBeNull();
    expect(itemDraftError(itemDraftFrom(item, 'passed'))).toBeNull();
  });
});

describe('summary', () => {
  it('drops empty statuses and sizes each share of the run', () => {
    const run = qaRun({
      items: [
        runItem(0, { status: 'passed' }),
        runItem(1, { status: 'passed' }),
        runItem(2, { status: 'failed' }),
        runItem(3),
      ],
    });
    expect(statusSegments(run)).toEqual([
      { status: 'pending', count: 1, percent: 25 },
      { status: 'passed', count: 2, percent: 50 },
      { status: 'failed', count: 1, percent: 25 },
    ]);
    expect(statusSegments(qaRun({ items: [] }))).toEqual([]);
  });
});

describe('signoff eligibility', () => {
  it('allows Approved only when every item passed', () => {
    const allPassed = qaRun({
      items: [
        runItem(0, { status: 'passed' }),
        runItem(1, { status: 'passed' }),
      ],
    });
    expect(signoffEligibility(allPassed).map((entry) => entry.allowed)).toEqual(
      [true, true, true],
    );
    expect(defaultVerdict(allPassed)).toBe('APPROVED');

    const twoOpen = qaRun({
      items: [runItem(0, { status: 'in_progress' }), runItem(1)],
    });
    const approved = signoffEligibility(twoOpen)[0];
    expect(approved).toEqual({
      verdict: 'APPROVED',
      allowed: false,
      reason: '2 items are not passed yet.',
    });
  });

  it('allows Conditional once nothing is pending or in progress, with conditions written', () => {
    const pending = qaRun({
      items: [
        runItem(0, { status: 'in_progress' }),
        runItem(1, { status: 'passed' }),
      ],
    });
    expect(signoffEligibility(pending)[1]).toEqual({
      verdict: 'CONDITIONAL',
      allowed: false,
      reason: '1 item is still pending or in progress.',
    });
    const settled = qaRun({
      items: [
        runItem(0, { status: 'passed' }),
        runItem(1, { status: 'passed' }),
      ],
    });
    expect(signoffEligibility(settled)[1]?.allowed).toBe(true);
    expect(signoffError(settled, 'CONDITIONAL', '  ')).toBe(
      'Write the conditions this approval depends on.',
    );
    expect(
      signoffError(settled, 'CONDITIONAL', 'Fix copy next release'),
    ).toBeNull();
  });

  it('offers no verdict while QA has a failure open, and says why', () => {
    const open = qaRun({
      items: [
        runItem(0, { status: 'passed' }),
        runItem(1, { status: 'blocked' }),
        runItem(2, { status: 'failed' }),
      ],
    });
    const reason =
      '2 items are failed, blocked or returned to dev. Sign off once QA has verified the fixes.';
    expect(signoffBlockedReason(open)).toBe(reason);
    expect(signoffEligibility(open)).toEqual([
      { verdict: 'APPROVED', allowed: false, reason },
      { verdict: 'CONDITIONAL', allowed: false, reason },
      { verdict: 'REJECTED', allowed: false, reason },
    ]);
    expect(
      signoffBlockedReason(
        qaRun({ items: [runItem(0, { status: 'returned_to_dev' })] }),
      ),
    ).toBe(
      '1 item is failed, blocked or returned to dev. Sign off once QA has verified the fix.',
    );
    expect(
      signoffBlockedReason(
        qaRun({ items: [runItem(0), runItem(1, { status: 'passed' })] }),
      ),
    ).toBeNull();
  });

  it('always allows Rejected, and refuses approving an empty run', () => {
    expect(signoffEligibility(qaRun({ items: [runItem(0)] }))[2].allowed).toBe(
      true,
    );
    expect(signoffError(qaRun({ items: [] }), 'APPROVED', '')).toBe(
      'This run has no items to approve.',
    );
    expect(defaultVerdict(qaRun({ items: [runItem(0)] }))).toBe('REJECTED');
  });

  it('builds the body with trimmed text and conditions only for Conditional', () => {
    expect(signoffPayload('APPROVED', '  ok  ', 'ignored')).toEqual({
      verdict: 'APPROVED',
      summary: 'ok',
    });
    expect(signoffPayload('CONDITIONAL', '', ' fix it ')).toEqual({
      verdict: 'CONDITIONAL',
      conditions: 'fix it',
    });
    expect(signoffPayload('REJECTED', ' ', '')).toEqual({
      verdict: 'REJECTED',
    });
  });
});

describe('errors', () => {
  it.each([
    [
      'QA_ITEM_STALE',
      'This item has changed (expected row version 3); reload and try again.',
    ],
    [
      'QA_RUN_CHANGED',
      'This run changed while you were signing off. Review the latest results and sign off again.',
    ],
  ])("offers a reload for the backend's %s conflict", (code, message) => {
    const cause = Object.assign(new Error('Request failed with status 409'), {
      status: 409,
      details: { code, message },
    });
    expect(isStaleRunConflict(cause)).toBe(true);
    expect(qaActionError(cause, 'x')).toEqual({ message, stale: true });
  });

  it('does not offer a reload for the signed-off 409, which a reload cannot fix', () => {
    const cause = Object.assign(new Error('x'), {
      status: 409,
      details: {
        message: 'This run is signed off. Reopen it to make changes.',
      },
    });
    expect(isStaleRunConflict(cause)).toBe(false);
  });

  it('flags a stale rowVersion 409 so the view can offer a reload', () => {
    const stale = apiError(409, 'Item rowVersion is stale');
    expect(isStaleRunConflict(stale)).toBe(true);
    expect(qaActionError(stale, 'x')).toEqual({
      message: 'Item rowVersion is stale',
      stale: true,
    });
    expect(isStaleRunConflict(apiError(409, 'Run is signed off'))).toBe(false);
    const coded = Object.assign(new Error('x'), {
      status: 409,
      details: { code: 'STALE_ROW_VERSION' },
    });
    expect(qaActionError(coded, 'x')).toEqual({
      message: STALE_RUN_MESSAGE,
      stale: true,
    });
  });

  it("shows the server's own sentence for 409, 400 and 403", () => {
    expect(
      qaActionError(apiError(409, 'No commit found for branch uat'), 'x'),
    ).toEqual({
      message: 'No commit found for branch uat',
      stale: false,
    });
    const validation = Object.assign(new Error('x'), {
      status: 400,
      details: { message: ['defectSeverity is required', 'for failed items'] },
    });
    expect(qaActionError(validation, 'x').message).toBe(
      'defectSeverity is required for failed items',
    );
    expect(qaActionError(apiError(403), 'x').message).toBe(
      'Your role cannot make this change.',
    );
    expect(qaActionError(apiError(404), 'x').message).toMatch(
      /no longer exists/,
    );
    expect(qaActionError(new Error('network'), 'fallback')).toEqual({
      message: 'fallback',
      stale: false,
    });
  });
});
