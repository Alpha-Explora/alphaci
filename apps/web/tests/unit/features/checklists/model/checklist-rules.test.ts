import {
  STALE_CHECKLIST_MESSAGE,
  automatedItemCount,
  checklistErrorMessage,
  checklistManageHref,
  isStaleConflict,
  itemCountLabel,
  needsTestIdentifier,
  sortChecklists,
  targetPersonaLabel,
  testIdentifierPlaceholder,
  updatedLabel,
  verificationTypeLabel,
} from '../../../../../src/features/checklists/model/checklist-rules';
import { apiError, checklist } from '../checklist-fixtures';

describe('checklist labels', () => {
  it('names personas the way the role badges do', () => {
    expect(targetPersonaLabel('developer')).toBe('Developer');
    expect(targetPersonaLabel('qa')).toBe('QA Team');
    expect(targetPersonaLabel('all')).toBe('Everyone');
  });

  it('names every verification type', () => {
    expect(verificationTypeLabel('manual')).toBe('Manual check');
    expect(verificationTypeLabel('playwright')).toBe('Playwright E2E');
    expect(verificationTypeLabel('unit_test')).toBe('Unit test');
    expect(verificationTypeLabel('bruno')).toBe('Bruno API');
  });

  it('asks for a test identifier only for automated checks', () => {
    expect(needsTestIdentifier('manual')).toBe(false);
    expect(needsTestIdentifier('playwright')).toBe(true);
    expect(testIdentifierPlaceholder('manual')).toBe('');
    expect(testIdentifierPlaceholder('bruno')).toMatch(/\.bru$/);
  });

  it('pluralises counts', () => {
    expect(itemCountLabel(1)).toBe('1 item');
    expect(itemCountLabel(3)).toBe('3 items');
  });

  it('counts automated items', () => {
    expect(automatedItemCount(checklist().items)).toBe(1);
  });

  it('describes when a checklist changed, relative to a fixed now', () => {
    const now = Date.parse('2026-09-25T12:00:00.000Z');
    expect(updatedLabel('2026-09-25T11:59:40.000Z', now)).toBe(
      'Updated just now',
    );
    expect(updatedLabel('2026-09-25T11:55:00.000Z', now)).toBe(
      'Updated 5 minutes ago',
    );
    expect(updatedLabel('2026-09-25T11:00:00.000Z', now)).toBe(
      'Updated 1 hour ago',
    );
    expect(updatedLabel('2026-09-22T12:00:00.000Z', now)).toBe(
      'Updated 3 days ago',
    );
    expect(updatedLabel('2026-06-01T12:00:00.000Z', now)).toBe(
      'Updated 2026-06-01',
    );
    expect(updatedLabel('not a date', now)).toBe('Updated recently');
  });
});

describe('checklist ordering', () => {
  it('puts active checklists first, newest change first', () => {
    const sorted = sortChecklists([
      checklist({ id: 'old', updatedAt: '2026-09-01T00:00:00.000Z' }),
      checklist({
        id: 'archived',
        archivedAt: '2026-09-24T00:00:00.000Z',
        updatedAt: '2026-09-24T00:00:00.000Z',
      }),
      checklist({ id: 'new', updatedAt: '2026-09-20T00:00:00.000Z' }),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(['new', 'old', 'archived']);
  });
});

describe('checklist links and errors', () => {
  it('links a lead to the Checklists page on the owning team, opened on the checklist', () => {
    expect(checklistManageHref('ws 1')).toBe('/checklists?workspace=ws+1');
    expect(checklistManageHref('ws-1', 'cl-1')).toBe(
      '/checklists?workspace=ws-1&checklist=cl-1',
    );
  });

  it('turns a stale-version 409 into the reload message', () => {
    const stale = apiError(409, 'Checklist version mismatch');
    expect(checklistErrorMessage(stale, 'x')).toBe(STALE_CHECKLIST_MESSAGE);
    expect(isStaleConflict(stale)).toBe(true);
  });

  it('tells the other 409s apart', () => {
    expect(
      checklistErrorMessage(
        apiError(409, 'A checklist with this name already exists'),
        'x',
      ),
    ).toMatch(/already has a checklist/);
    expect(
      checklistErrorMessage(apiError(409, 'Checklist is archived'), 'x'),
    ).toMatch(/archived/);
    expect(isStaleConflict(apiError(409, 'Checklist is archived'))).toBe(false);
  });

  it('maps role and membership errors, and falls back otherwise', () => {
    expect(checklistErrorMessage(apiError(403), 'x')).toMatch(
      /Product owners and admins/,
    );
    expect(checklistErrorMessage(apiError(404), 'x')).toMatch(
      /no longer exists/,
    );
    expect(checklistErrorMessage(new Error('boom'), 'fallback')).toBe(
      'fallback',
    );
    expect(checklistErrorMessage(null, 'fallback')).toBe('fallback');
  });
});
