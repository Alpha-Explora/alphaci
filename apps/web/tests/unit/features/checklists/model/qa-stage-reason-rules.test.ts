import {
  normalizeFailure,
  stageMissingLine,
} from '../../../../../src/features/checklists/model/qa-automation-rules';
import type { QaStageResult } from '../../../../../src/features/checklists/model/qa-automation-types';

const ESC = String.fromCharCode(27);

function quality(status: QaStageResult['status']): QaStageResult {
  return {
    stage: 'quality',
    status,
    runId: 1,
    runUrl: null,
    reportedAt: '2026-09-25T06:50:00.000Z',
    tests: null,
  };
}

describe('a listed failure', () => {
  it('has its colour codes removed', () => {
    expect(
      normalizeFailure({
        name: `${ESC}[1mcart${ESC}[22m`,
        message: `${ESC}[31mboom${ESC}[39m`,
      }),
    ).toEqual({
      name: 'cart',
      message: 'boom',
    });
  });
});

describe('stageMissingLine', () => {
  it('blames a failed Quality for a missing Verify', () => {
    expect(stageMissingLine('verify', 'abcdef1234', quality('failure'))).toBe(
      'Not run: Quality failed on abcdef1 first',
    );
    expect(stageMissingLine('verify', null, quality('failure'))).toBe(
      'Not run: Quality failed first',
    );
  });

  it('says not reported yet when nothing upstream failed, or for Quality itself', () => {
    expect(stageMissingLine('verify', 'abcdef1234', quality('success'))).toBe(
      'Not reported for abcdef1 yet',
    );
    expect(stageMissingLine('verify', null, null)).toBe('Not reported yet');
    expect(stageMissingLine('quality', 'abcdef1234', quality('failure'))).toBe(
      'Not reported for abcdef1 yet',
    );
  });
});
