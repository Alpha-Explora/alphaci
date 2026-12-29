import { dueLabel } from './backlog-schedule-rules';
import { personName } from './board-rules';
import { needsTestIdentifier } from './checklist-rules';
import type {
  RequirementItemInput,
  StoryDraft,
  StoryPerson,
  StoryRowDraft,
} from './requirement-types';

export function blankStory(title = ''): StoryDraft {
  return {
    title,
    acceptanceCriteria: '',
    verificationType: 'manual',
    testIdentifier: '',
    priority: '',
    dueDate: '',
    assigneeId: '',
  };
}

export function blankStoryRow(title = ''): StoryRowDraft {
  return { ...blankStory(title), open: false };
}

export function newStoryPayload(story: StoryDraft): RequirementItemInput {
  const criteria = story.acceptanceCriteria.trim();
  const named = needsTestIdentifier(story.verificationType);
  const test = named ? story.testIdentifier.trim() : '';
  return {
    title: story.title.trim(),
    ...(criteria ? { acceptanceCriteria: criteria } : {}),
    ...(named ? { verificationType: story.verificationType } : {}),
    ...(test ? { testIdentifier: test } : {}),
    ...(story.priority ? { priority: story.priority } : {}),
    ...(story.dueDate ? { dueDate: story.dueDate } : {}),
    ...(story.assigneeId ? { assigneeId: story.assigneeId } : {}),
  };
}

export function isBlankStory(story: StoryDraft): boolean {
  return JSON.stringify(newStoryPayload(story)) === '{"title":""}';
}

export function isUntitledStory(story: StoryDraft): boolean {
  return !story.title.trim() && !isBlankStory(story);
}

export function storyNote(
  story: StoryDraft,
  people: readonly StoryPerson[],
  today: string,
): string {
  const person = people.find(({ id }) => id === story.assigneeId);
  return [
    person ? personName(person) : null,
    story.dueDate ? dueLabel(story.dueDate, today) : null,
    story.acceptanceCriteria.trim() ? 'Acceptance criteria' : null,
  ]
    .filter((part) => part !== null)
    .join(' · ');
}
