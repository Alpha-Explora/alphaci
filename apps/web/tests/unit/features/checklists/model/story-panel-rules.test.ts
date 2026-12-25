import type { QaHistoryEvent } from '@/features/checklists/model/qa-history-types';
import {
  dueText,
  panelTestCases,
  qaResultText,
  storyEventLabel,
} from '@/features/checklists/model/story-panel-rules';
import type { TestCaseStatus } from '@/features/checklists/model/test-case-types';

const definition = (id: string) => ({
  id,
  position: 0,
  title: `Case ${id}`,
  expectedResult: null,
  rowVersion: 1,
});
const ran = (id: string, status: TestCaseStatus) => ({
  ...definition(id),
  sourceTestCaseId: id,
  status,
  notes: null,
  verifiedBy: null,
  verifiedAt: null,
  definitionRowVersion: 1,
});
const defined = {
  testCategories: [
    {
      id: 'category',
      position: 0,
      name: 'Happy path',
      rowVersion: 1,
      testCases: [definition('a'), definition('b')],
    },
  ],
};

describe('the story panel', () => {
  it('writes a due date out and says when it is late', () => {
    const today = '2026-12-25';
    expect(dueText({ dueDate: null }, 'todo', today)).toBeNull();
    expect(dueText({ dueDate: '2026-12-29' }, 'todo', today, 'en-US')).toEqual({
      text: 'Dec 29, 2026',
      late: false,
    });
    expect(dueText({ dueDate: '2026-12-23' }, 'todo', today, 'en-US')).toEqual({
      text: 'Dec 23, 2026 · 2 days late',
      late: true,
    });
    expect(
      dueText({ dueDate: '2026-12-23' }, 'done', today, 'en-US')?.late,
    ).toBe(false);
  });

  it('counts the test cases QA passed, leaving out those that do not apply', () => {
    expect(panelTestCases(null, null)).toEqual({ summary: '', cases: [] });
    expect(panelTestCases(defined, null)).toMatchObject({
      summary: '0 of 2 passed',
      cases: [{ status: 'pending' }, { status: 'pending' }],
    });
    expect(
      panelTestCases(defined, {
        testCategories: [
          {
            id: 'category',
            name: 'Happy path',
            rowVersion: 1,
            testCases: [
              ran('a', 'passed'),
              ran('b', 'failed'),
              ran('c', 'not_applicable'),
            ],
          },
        ],
      }).summary,
    ).toBe('1 of 2 passed');
  });

  it('says what happened in plain words', () => {
    const event = (over: Partial<QaHistoryEvent>) =>
      storyEventLabel({
        type: 'status_changed',
        fromStatus: 'pending',
        toStatus: 'failed',
        payload: {},
        ...over,
      } as QaHistoryEvent);
    expect(event({})).toBe('QA failed');
    expect(event({ type: 'progress_changed', toStatus: 'done' })).toBe(
      'Sent to QA',
    );
    expect(event({ type: 'fix_requested' })).toBe('Fix ready for QA retest');
    expect(
      event({
        fromStatus: 'passed',
        toStatus: 'passed',
        payload: { poStatus: 'passed' },
      }),
    ).toBe('Accepted by Product Owner');
    expect(qaResultText('failed')).toEqual({ text: 'Failed', tone: 'bad' });
    expect(qaResultText(null)).toBeNull();
  });
});
