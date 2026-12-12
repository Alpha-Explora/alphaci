import {
  automatedBadgeLabel,
  automatedStatusLabel,
  automatedStatusTone,
  dispatchBlockedReason,
  dispatchError,
  failuresToggleLabel,
  hasStageResults,
  isUnconfirmedPass,
  listedFailures,
  MAX_LISTED_FAILURES,
  normalizeAutomatedResult,
  normalizeFailure,
  normalizeRunAutomation,
  stageTestCases,
  qaSignInHref,
  roleCanDispatch,
  stagePassShare,
  stageRunLabel,
  stageRunTone,
  stageTestsLabel,
  unlistedFailuresNote,
  verifySettledSince,
} from '../../../../../src/features/checklists/model/qa-automation-rules';
import type {
  QaAutomatedItemResult,
  QaAutomatedStatus,
  QaStageTests,
} from '../../../../../src/features/checklists/model/qa-automation-types';
import { ApiError } from '../../../../../src/shared/api/request';
import {
  automated,
  automation,
  RUN_URL,
  verifyFailure,
} from '../qa-automation-fixtures';

function item(
  overrides: Partial<QaAutomatedItemResult> = {},
): QaAutomatedItemResult {
  return {
    source: 'playwright',
    stage: 'verify',
    status: 'failed',
    scope: 'spec',
    matchedSpec: 'e2e/checkout.spec.ts',
    failure: null,
    runId: 1,
    runUrl: null,
    reportedAt: null,
    inferred: false,
    ...overrides,
  };
}

function tests(overrides: Partial<QaStageTests> = {}): QaStageTests {
  return {
    total: 20,
    passed: 18,
    failed: 2,
    failures: [],
    failuresTruncated: false,
    ...overrides,
  };
}

describe('labels', () => {
  it('names every automated status with its tone', () => {
    const expected: Array<[QaAutomatedStatus, string, string]> = [
      ['passed', 'Passed', 'success'],
      ['failed', 'Failed', 'danger'],
      ['unknown', 'Unknown', 'neutral'],
      ['not_run', 'Not run', 'neutral'],
    ];
    for (const [status, label, tone] of expected) {
      expect(automatedStatusLabel(status)).toBe(label);
      expect(automatedStatusTone(status)).toBe(tone);
    }
    expect(automatedStatusLabel('bogus' as QaAutomatedStatus)).toBe('Unknown');
    expect(automatedStatusTone('bogus' as QaAutomatedStatus)).toBe('neutral');
  });

  it('labels a stage run, with unknown for anything unrecognised', () => {
    expect(stageRunLabel('success')).toBe('Passed');
    expect(stageRunLabel('failure')).toBe('Failed');
    expect(stageRunLabel('running')).toBe('Running');
    expect(stageRunLabel('cancelled')).toBe('Cancelled');
    expect(stageRunLabel(null)).toBe('Unknown');
    expect(stageRunLabel('queued' as never)).toBe('Unknown');
    expect(stageRunTone('success')).toBe('success');
    expect(stageRunTone('failure')).toBe('danger');
    expect(stageRunTone('running')).toBe('brand');
    expect(stageRunTone('cancelled')).toBe('neutral');
    expect(stageRunTone(null)).toBe('neutral');
    expect(stageRunTone('queued' as never)).toBe('neutral');
  });
});

describe('normalizeRunAutomation', () => {
  it('reads a full payload', () => {
    const result = normalizeRunAutomation(automation());
    expect(result.verify).toEqual({
      stage: 'verify',
      status: 'failure',
      runId: 1234567890,
      runUrl: RUN_URL,
      reportedAt: '2026-09-25T06:57:00.000Z',
      tests: {
        total: 20,
        passed: 18,
        failed: 2,
        failures: [
          {
            name: 'e2e/checkout.spec.ts › pays with a saved card',
            message: expect.stringContaining('Timed out'),
          },
          {
            name: 'e2e/cart.spec.ts › applies a coupon per line',
            message: 'Expected ₱2,480, received ₱2,700',
          },
        ],
        failuresTruncated: false,
        passes: null,
        cases: null,
      },
    });
    expect(result.quality?.status).toBe('success');
    expect(hasStageResults(result)).toBe(true);
  });

  it.each([undefined, null, 'nope', 42, [], {}])(
    'tolerates an absent or malformed automation (%p)',
    (raw) => {
      const result = normalizeRunAutomation(raw);
      expect(result).toEqual({ verify: null, quality: null });
      expect(hasStageResults(result)).toBe(false);
    },
  );

  it('turns every missing or wrongly typed stage field into null', () => {
    const result = normalizeRunAutomation({
      verify: {},
      quality: {
        status: 'queued',
        runId: '7',
        runUrl: 3,
        reportedAt: 'yesterday',
        tests: 'x',
      },
    });
    expect(result.verify).toEqual({
      stage: 'verify',
      status: null,
      runId: null,
      runUrl: null,
      reportedAt: null,
      tests: null,
    });
    expect(result.quality).toEqual({
      stage: 'quality',
      status: null,
      runId: null,
      runUrl: null,
      reportedAt: null,
      tests: null,
    });
  });

  it('takes the stage from the key, not the payload', () => {
    expect(
      normalizeRunAutomation({
        verify: { stage: 'quality', status: 'success' },
      }).verify?.stage,
    ).toBe('verify');
  });

  it('keeps only http(s) run links', () => {
    const link = (runUrl: unknown) =>
      normalizeRunAutomation({ verify: { runUrl } }).verify?.runUrl;
    expect(link('javascript:alert(1)')).toBeNull();
    expect(link('//evil.example.com')).toBeNull();
    expect(link('https://')).toBeNull();
    expect(link('  https://github.com/a/b/actions/runs/1  ')).toBe(
      'https://github.com/a/b/actions/runs/1',
    );
  });

  it('normalises partial test counts and failures', () => {
    const result = normalizeRunAutomation({
      verify: {
        tests: {
          total: 12.9,
          passed: -1,
          failures: [
            { name: 'a' },
            { message: 'no name' },
            null,
            { name: '  ' },
            { name: 'b', message: 3 },
          ],
          failuresTruncated: 'yes',
        },
      },
    });
    expect(result.verify?.tests).toEqual({
      total: 12,
      passed: null,
      failed: null,
      failures: [
        { name: 'a', message: '' },
        { name: 'b', message: '' },
      ],
      failuresTruncated: false,
      passes: null,
      cases: null,
    });
    expect(
      normalizeRunAutomation({ verify: { tests: { failures: 'x' } } }).verify
        ?.tests?.failures,
    ).toEqual([]);
  });

  it('names a failure only when it has a name', () => {
    expect(normalizeFailure({ name: 'x', message: ' boom ' })).toEqual({
      name: 'x',
      message: 'boom',
    });
    expect(normalizeFailure({ message: 'boom' })).toBeNull();
    expect(normalizeFailure('x')).toBeNull();
  });
});

describe('normalizeAutomatedResult', () => {
  it('reads a full item result', () => {
    expect(normalizeAutomatedResult(automated())).toEqual({
      source: 'playwright',
      stage: 'verify',
      status: 'failed',
      scope: 'spec',
      matchedSpec: 'e2e/checkout.spec.ts',
      failure: {
        name: 'e2e/checkout.spec.ts › pays with a saved card',
        message: 'Timed out 5000ms',
      },
      runId: 1234567890,
      runUrl: RUN_URL,
      reportedAt: '2026-09-25T06:57:00.000Z',
      inferred: false,
    });
  });

  it.each([undefined, null, 'failed', 1, []])(
    'is null for a manual item or junk (%p)',
    (raw) => {
      expect(normalizeAutomatedResult(raw)).toBeNull();
    },
  );

  it('reads an object with nothing recognisable as unknown, never as hidden', () => {
    expect(normalizeAutomatedResult({})).toEqual({
      source: null,
      stage: null,
      status: 'unknown',
      scope: null,
      matchedSpec: null,
      failure: null,
      runId: null,
      runUrl: null,
      reportedAt: null,
      inferred: false,
    });
    expect(
      normalizeAutomatedResult({
        status: 'flaky',
        scope: 'file',
        source: 'cypress',
      }),
    ).toMatchObject({
      status: 'unknown',
      scope: null,
      source: null,
    });
  });
});

describe('stage figures', () => {
  it('says passed out of total only when both are known', () => {
    expect(stageTestsLabel(tests())).toBe('18 / 20 passed');
    expect(stageTestsLabel(tests({ total: null }))).toBeNull();
    expect(stageTestsLabel(tests({ passed: null }))).toBeNull();
    expect(stageTestsLabel(null)).toBeNull();
  });

  it('gives the passed share for the bar', () => {
    expect(stagePassShare(tests())).toBe(90);
    expect(stagePassShare(tests({ passed: 30 }))).toBe(100);
    expect(stagePassShare(tests({ total: 0, passed: 0 }))).toBeNull();
    expect(stagePassShare(tests({ passed: null }))).toBeNull();
    expect(stagePassShare(null)).toBeNull();
  });

  it('lists at most 20 failures and counts the rest', () => {
    const many = Array.from({ length: 25 }, (_, index) => ({
      name: `t${index}`,
      message: '',
    }));
    expect(listedFailures(tests({ failures: many }))).toHaveLength(
      MAX_LISTED_FAILURES,
    );
    expect(listedFailures(null)).toEqual([]);
    expect(unlistedFailuresNote(tests({ failures: many, failed: 25 }))).toBe(
      '5 more failures not listed.',
    );
  });

  it('uses the failed count when CI truncated the list', () => {
    const twenty = Array.from({ length: 20 }, (_, index) => ({
      name: `t${index}`,
      message: '',
    }));
    expect(
      unlistedFailuresNote(
        tests({ failures: twenty, failed: 21, failuresTruncated: true }),
      ),
    ).toBe('1 more failure not listed.');
    expect(
      unlistedFailuresNote(
        tests({ failures: twenty, failed: null, failuresTruncated: true }),
      ),
    ).toBe('More failures than listed — open the run for the full list.');
  });

  it('labels the failures disclosure', () => {
    const one = [{ name: 'a', message: '' }];
    const two = [...one, { name: 'b', message: '' }];
    expect(
      failuresToggleLabel(tests({ failures: two, failed: 2 }), false),
    ).toBe('Show 2 failures');
    expect(failuresToggleLabel(tests({ failures: one, failed: 1 }), true)).toBe(
      'Hide 1 failure',
    );
    expect(
      failuresToggleLabel(tests({ failures: two, failed: 23 }), false),
    ).toBe('Show 2 of 23 failures');
    expect(
      failuresToggleLabel(tests({ failures: two, failed: null }), false),
    ).toBe('Show 2 failures');
    expect(
      failuresToggleLabel(tests({ failures: [], failed: 5 }), false),
    ).toBeNull();
    expect(failuresToggleLabel(null, false)).toBeNull();
  });

  it('has no note when every failure is listed', () => {
    expect(
      unlistedFailuresNote(
        tests({ failures: [{ name: 'a', message: '' }], failed: 1 }),
      ),
    ).toBeNull();
    expect(unlistedFailuresNote(null)).toBeNull();
  });
});

describe('dispatch copy', () => {
  it('offers Run Playwright to the roles that start runs', () => {
    expect(roleCanDispatch('qa')).toBe(true);
    expect(roleCanDispatch('lead')).toBe(true);
    expect(roleCanDispatch('admin')).toBe(true);
    expect(roleCanDispatch('member')).toBe(false);
    expect(roleCanDispatch(null)).toBe(false);
  });

  it('blocks a signed-off run with a reason', () => {
    expect(dispatchBlockedReason({ status: 'open' })).toBeNull();
    expect(dispatchBlockedReason({ status: 'signed_off' })).toBe(
      'This run is signed off, so Playwright cannot run on it until it is reopened.',
    );
  });

  it('maps each dispatch error to a clear message', () => {
    const reauth = dispatchError(
      new ApiError('x', 409, { code: 'GITHUB_REAUTH', message: 'reauth' }),
    );
    expect(reauth).toEqual({
      message: expect.stringMatching(/sign in again/),
      signIn: true,
      failures: [],
    });
    expect(
      dispatchError(
        new ApiError('x', 409, { error: { code: 'github_reauth' } }),
      ).signIn,
    ).toBe(true);
    expect(
      dispatchError(
        new ApiError('x', 409, { code: 'VERIFY_WORKFLOW_MISSING' }),
      ),
    ).toEqual({
      message: expect.stringMatching(/no verify workflow/),
      signIn: false,
      failures: [],
    });
    expect(
      dispatchError(
        new ApiError('x', 409, { message: 'QA run is signed off.' }),
      ).message,
    ).toBe('QA run is signed off.');
    expect(
      dispatchError(
        new ApiError('x', 409, { message: ['Run', 'is signed off.'] }),
      ).message,
    ).toBe('Run is signed off.');
    expect(dispatchError(new ApiError('x', 409, undefined)).message).toMatch(
      /signed off/,
    );
    expect(dispatchError(new ApiError('x', 403, {})).message).toBe(
      'GitHub refused to start Playwright.',
    );
    expect(dispatchError(new ApiError('x', 404, {})).message).toMatch(
      /no longer exists/,
    );
    expect(dispatchError(new ApiError('x', 401, {})).signIn).toBe(true);
    expect(dispatchError(new ApiError('x', 500, {})).message).toMatch(
      /could not be started/,
    );
    expect(dispatchError(new Error('network')).message).toMatch(
      /could not be started/,
    );
    expect(dispatchError(null).signIn).toBe(false);
  });

  it("shows the server's own reason for a 403, never an invented role message", () => {
    const refused = dispatchError(
      new ApiError('x', 403, {
        message: 'Resource not accessible by personal access token',
      }),
    );
    expect(refused).toEqual({
      message: 'Resource not accessible by personal access token',
      signIn: false,
      failures: [],
    });
    expect(dispatchError(new ApiError('x', 403, {})).message).not.toMatch(
      /role/i,
    );
    expect(
      dispatchError(new ApiError('x', 403, { message: '   ' })).message,
    ).toBe('GitHub refused to start Playwright.');
  });

  it('never shows raw HTML and keeps server sentences short', () => {
    const html = '<html><body><h1>403 Forbidden</h1></body></html>';
    expect(dispatchError(new ApiError('x', 403, html)).message).toBe(
      'GitHub refused to start Playwright.',
    );
    expect(
      dispatchError(new ApiError('x', 403, { message: html })).message,
    ).toBe('GitHub refused to start Playwright.');
    const long = dispatchError(
      new ApiError('x', 403, { message: `${'a '.repeat(400)}` }),
    ).message;
    expect(long.length).toBeLessThanOrEqual(240);
    expect(long.endsWith('…')).toBe(true);
    expect(
      dispatchError(new ApiError('x', 403, { message: 'no\n  write\taccess' }))
        .message,
    ).toBe('no write access');
  });

  it("lists each repository the server says refused, with the server's reason", () => {
    const copy = dispatchError(
      new ApiError('x', 403, {
        message: 'GitHub refused to start the workflow in every repository.',
        failed: [
          {
            projectId: 'p1',
            repoFullName: 'tone/logistics2cicd-fe',
            code: 'GITHUB_FORBIDDEN',
            message: 'Resource not accessible by integration',
          },
          {
            projectId: 'p2',
            repoFullName: 'tone/logistics2cicd-be',
            code: 'X',
            message: '<b>bad</b>',
          },
          { projectId: 'p3', message: 'No repo name' },
          'junk',
        ],
      }),
    );
    expect(copy.message).toBe(
      'GitHub refused to start the workflow in every repository.',
    );
    expect(copy.failures).toEqual([
      'logistics2cicd-fe — Resource not accessible by integration',
      'logistics2cicd-be — GitHub refused to start Playwright.',
      'No repo name',
    ]);
  });

  it('keeps the sign-in and missing-workflow copy even when failures are listed', () => {
    const reauth = dispatchError(
      new ApiError('x', 409, {
        code: 'GITHUB_REAUTH',
        message: 'token expired',
        failed: [{ repoFullName: 't/a', message: 'expired' }],
      }),
    );
    expect(reauth.signIn).toBe(true);
    expect(reauth.message).toMatch(/sign in again/);
    expect(reauth.failures).toEqual(['a — expired']);
  });

  it("keeps the 401, 404 and 5xx copy rather than the server's text", () => {
    expect(
      dispatchError(new ApiError('x', 401, { message: 'jwt expired' })).message,
    ).toMatch(/session has ended/);
    expect(
      dispatchError(new ApiError('x', 404, { message: 'Not Found' })).message,
    ).toMatch(/no longer exists/);
    expect(
      dispatchError(new ApiError('x', 502, { message: 'Bad gateway' })).message,
    ).toMatch(/could not be started/);
  });

  it('sends sign-in back to the project', () => {
    expect(qaSignInHref('project 1')).toBe('/login?next=/projects/project%201');
  });
});

describe('verifySettledSince', () => {
  const since = Date.parse('2026-09-25T07:00:00.000Z');

  it('is true once verify reported, finished, after the dispatch', () => {
    const after = normalizeRunAutomation({
      verify: verifyFailure({ reportedAt: '2026-09-25T07:03:00.000Z' }),
    });
    expect(verifySettledSince(after, since)).toBe(true);
  });

  it('ignores an older report, a running one, and none at all', () => {
    expect(
      verifySettledSince(
        normalizeRunAutomation({ verify: verifyFailure() }),
        since,
      ),
    ).toBe(false);
    expect(
      verifySettledSince(
        normalizeRunAutomation({
          verify: verifyFailure({
            status: 'running',
            reportedAt: '2026-09-25T07:03:00.000Z',
          }),
        }),
        since,
      ),
    ).toBe(false);
    expect(verifySettledSince(normalizeRunAutomation(undefined), since)).toBe(
      false,
    );
  });
});

describe('an inferred (unconfirmed) Playwright pass', () => {
  it('reads the flag only when it is exactly true', () => {
    expect(
      normalizeAutomatedResult(
        automated({ status: 'passed', failure: null, inferred: true }),
      )?.inferred,
    ).toBe(true);
    expect(
      normalizeAutomatedResult(automated({ status: 'passed', failure: null }))
        ?.inferred,
    ).toBe(false);
    expect(
      normalizeAutomatedResult({
        ...automated({ status: 'passed' }),
        inferred: 'true',
      })?.inferred,
    ).toBe(false);
  });

  it('is unconfirmed only for a pass', () => {
    expect(isUnconfirmedPass(item({ status: 'passed', inferred: true }))).toBe(
      true,
    );
    expect(isUnconfirmedPass(item({ status: 'passed', inferred: false }))).toBe(
      false,
    );
    expect(isUnconfirmedPass(item({ status: 'failed', inferred: true }))).toBe(
      false,
    );
  });
});

describe('stageTestCases', () => {
  const base = {
    total: 3,
    passed: 2,
    failed: 1,
    failures: [{ name: 'a > broken', message: 'boom' }],
    failuresTruncated: false,
  };

  it("uses the pipeline's own records when it sends them", () => {
    const cases = [
      { title: 'x > t', status: 'passed' as const, description: 'checks t' },
    ];
    expect(stageTestCases({ ...base, cases, passes: ['x > t'] })).toBe(cases);
  });

  it('builds the list from failures and passing names when there are no records', () => {
    expect(
      stageTestCases({
        ...base,
        cases: null,
        passes: ['a > fine', 'b > fine'],
      }),
    ).toEqual([
      { title: 'a > broken', status: 'failed', error: { message: 'boom' } },
      { title: 'a > fine', status: 'passed' },
      { title: 'b > fine', status: 'passed' },
    ]);
  });

  it('is null without either, so the stage keeps its plain failure list', () => {
    expect(stageTestCases({ ...base, cases: null, passes: null })).toBeNull();
    expect(stageTestCases(null)).toBeNull();
  });

  it('reads the records and the names off the wire', () => {
    const tests = normalizeRunAutomation({
      verify: {
        tests: {
          ...base,
          passes: ['a > fine', 3],
          cases: [{ title: 'a > fine', status: 'passed' }, { nope: 1 }],
        },
      },
    }).verify?.tests;
    expect(tests?.passes).toEqual(['a > fine']);
    expect(tests?.cases).toEqual([
      expect.objectContaining({ title: 'a > fine', status: 'passed' }),
    ]);
  });
});

describe('an unlinked item (no test identifier)', () => {
  it('parses the status the backend sends, and still survives an unknown one', () => {
    expect(
      normalizeAutomatedResult({
        source: 'playwright',
        stage: 'verify',
        status: 'unlinked',
        scope: 'stage',
      })?.status,
    ).toBe('unlinked');
    expect(normalizeAutomatedResult({ status: 'something_new' })?.status).toBe(
      'unknown',
    );
  });

  it('reads neutral, never as a pass', () => {
    expect(automatedStatusTone('unlinked')).toBe('neutral');
    expect(automatedStatusLabel('unlinked')).toBe('Not linked');
    expect(automatedBadgeLabel('unlinked', true)).toBe('Not linked');
    expect(isUnconfirmedPass({ status: 'unlinked', inferred: true })).toBe(
      false,
    );
  });
});
