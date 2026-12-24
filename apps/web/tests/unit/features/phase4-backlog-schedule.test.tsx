import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { requirementsRepository } from '@/features/checklists/data/requirements-repository';
import {
  dueLabel,
  dueState,
  scheduleFrom,
  scheduleInput,
  todayDateOnly,
} from '@/features/checklists/model/backlog-schedule-rules';
import type { RequirementItem } from '@/features/checklists/model/requirement-types';

const TODAY = '2026-10-28';

function story(overrides: Partial<RequirementItem> = {}): RequirementItem {
  return {
    id: 'item-1',
    requirementId: 'req-1',
    position: 0,
    title: 'Pay by card',
    acceptanceCriteria: null,
    verificationType: 'manual',
    testIdentifier: null,
    progress: 'todo',
    progressBy: null,
    progressAt: null,
    rowVersion: 1,
    canSetProgress: true,
    testCategories: [],
    dueDate: null,
    priority: null,
    ...overrides,
  };
}

describe('backlog schedule rules', () => {
  it('reads the schedule only when the server sends it', () => {
    expect(scheduleFrom({ dueDate: '2026-11-14', priority: 'high' })).toEqual({
      dueDate: '2026-11-14',
      priority: 'high',
    });
    expect(scheduleFrom({ dueDate: null })).toEqual({
      dueDate: null,
      priority: null,
    });
    expect(scheduleFrom({})).toEqual({});
  });

  it('says how close a date is, and never calls a Done story overdue', () => {
    expect(dueState({ dueDate: '2026-10-27', progress: 'todo' }, TODAY)).toBe(
      'overdue',
    );
    expect(dueState({ dueDate: TODAY, progress: 'in_progress' }, TODAY)).toBe(
      'due_today',
    );
    expect(dueState({ dueDate: '2026-10-31', progress: 'todo' }, TODAY)).toBe(
      'due_soon',
    );
    expect(dueState({ dueDate: '2026-11-30', progress: 'todo' }, TODAY)).toBe(
      'scheduled',
    );
    expect(
      dueState({ dueDate: '2026-10-01', progress: 'done' }, TODAY),
    ).toBeNull();
    expect(dueState({ dueDate: null, progress: 'todo' }, TODAY)).toBeNull();
  });

  it('labels the date in words', () => {
    expect(dueLabel('2026-10-26', TODAY)).toBe('Overdue by 2 days');
    expect(dueLabel('2026-10-27', TODAY)).toBe('Overdue by 1 day');
    expect(dueLabel(TODAY, TODAY)).toBe('Due today');
    expect(dueLabel('2026-10-29', TODAY)).toBe('Due tomorrow');
    expect(dueLabel('2026-11-14', TODAY, 'en-GB')).toBe('Due 14 Nov');
    expect(dueLabel('2027-01-05', TODAY, 'en-GB')).toBe('Due 5 Jan 2027');
  });

  it('counts days across a month end and a leap day', () => {
    expect(
      dueState({ dueDate: '2028-03-01', progress: 'todo' }, '2028-02-28'),
    ).toBe('due_soon');
    expect(dueLabel('2028-02-29', '2028-02-28')).toBe('Due tomorrow');
  });

  it('sends only what changed', () => {
    const item = story({ dueDate: '2026-11-14', priority: 'high' });
    expect(
      scheduleInput({ dueDate: '2026-11-14', priority: 'high' }, item),
    ).toBeNull();
    expect(scheduleInput({ dueDate: '', priority: 'high' }, item)).toEqual({
      dueDate: null,
    });
    expect(
      scheduleInput({ dueDate: '2026-11-15', priority: '' }, item),
    ).toEqual({ dueDate: '2026-11-15', priority: null });
  });

  it("reads today in the viewer's calendar", () => {
    expect(todayDateOnly(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});
