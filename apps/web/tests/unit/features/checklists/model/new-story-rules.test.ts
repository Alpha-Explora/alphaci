import {
  blankStory,
  isBlankStory,
  isUntitledStory,
  newStoryPayload,
  storyNote,
} from '../../../../../src/features/checklists/model/new-story-rules';

const PEOPLE = [{ id: 'u-1', login: 'sam' }];

describe('a new story', () => {
  it('sends only what was filled in', () => {
    expect(newStoryPayload(blankStory(' Pay '))).toEqual({ title: 'Pay' });
    expect(
      newStoryPayload({
        title: 'Pay',
        acceptanceCriteria: ' Receipt ',
        verificationType: 'playwright',
        testIdentifier: ' pay.spec.ts ',
        priority: 'high',
        dueDate: '2027-01-08',
        assigneeId: 'u-1',
      }),
    ).toEqual({
      title: 'Pay',
      acceptanceCriteria: 'Receipt',
      verificationType: 'playwright',
      testIdentifier: 'pay.spec.ts',
      priority: 'high',
      dueDate: '2027-01-08',
      assigneeId: 'u-1',
    });
  });

  it('drops a test name typed before going back to a manual check', () => {
    expect(
      newStoryPayload({ ...blankStory('Pay'), testIdentifier: 'pay.spec.ts' }),
    ).toEqual({ title: 'Pay' });
  });

  it('is blank until something is filled in, and then needs a title', () => {
    expect(isBlankStory(blankStory('  '))).toBe(true);
    expect(isUntitledStory(blankStory())).toBe(false);
    const untitled = { ...blankStory(), priority: 'low' as const };
    expect(isBlankStory(untitled)).toBe(false);
    expect(isUntitledStory(untitled)).toBe(true);
  });

  it('sums up its folded details', () => {
    const today = '2027-01-08';
    expect(storyNote(blankStory('Pay'), PEOPLE, today)).toBe('');
    expect(
      storyNote(
        {
          ...blankStory('Pay'),
          assigneeId: 'u-1',
          dueDate: today,
          acceptanceCriteria: 'Receipt',
        },
        PEOPLE,
        today,
      ),
    ).toBe('@sam · Due today · Acceptance criteria');
  });
});
