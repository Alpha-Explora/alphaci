import {
  auditClock,
  auditDays,
} from '../../../../../../src/features/projects/detail/model/audit-day-rules';
import {
  auditDetail,
  isTrouble,
  storyChangeLabel,
} from '../../../../../../src/features/projects/detail/model/audit-detail-rules';
import type { AuditRow } from '../../../../../../src/features/projects/detail/model/audit-event-rules';
import {
  auditCsv,
  auditFileName,
} from '../../../../../../src/features/projects/detail/model/audit-export-rules';
import {
  activeAuditFilters,
  auditRequest,
  NO_AUDIT_FILTERS,
} from '../../../../../../src/features/projects/detail/model/audit-filter-rules';

const STORY = 'Pay with a saved card';

describe('auditDetail', () => {
  const detail = (
    metadata: Record<string, unknown>,
    message = 'QA requirement "Checkout" updated',
    subject: string | null = STORY,
  ) => auditDetail({ message, metadata, subject }, 'Label');

  it.each([
    [{ from: 'in_progress', to: 'done' }, 'In progress to In QA'],
    [{ fromStatus: 'pending', toStatus: 'failed' }, 'Not tested to Failed'],
    [{ fromColumn: 'Doing', toColumn: 'Review' }, 'Doing to Review'],
    [{ fromAssignee: null, toAssignee: 'ana' }, 'to ana'],
    [{ toAssignee: null }, 'to nobody'],
    [
      { dueDate: '2026-12-30', priority: 'high' },
      'due 2026-12-30, high priority',
    ],
    [{ dueDate: null }, 'no due date'],
  ])('says what changed for %j', (metadata, change) => {
    expect(detail(metadata)).toBe(`${STORY} · ${change}`);
  });

  it('falls back to the Feature, then to the message, and hides code words', () => {
    expect(detail({}, 'QA requirement "Checkout" updated', null)).toBe(
      'Checkout',
    );
    expect(
      detail(
        { verdict: 'approved' },
        'QA run for Project "Shop": signed_off',
        null,
      ),
    ).toBe('Approved');
    expect(detail({}, 'QA run for Project "Shop": reopened', null)).toBeNull();
    expect(detail({}, 'Variable API_URL saved', null)).toBe(
      'Variable API_URL saved',
    );
    expect(detail({}, 'label', null)).toBeNull();
  });

  it('shows a written reason, never a code', () => {
    expect(
      detail({ reason: 'Hotfix for the outage' }, 'Gate overridden', null),
    ).toBe('Gate overridden · Reason: Hotfix for the outage');
    expect(detail({ reason: 'po_rejected' })).toBe(STORY);
  });
});

describe('what an event is called', () => {
  it('names the kind of story change', () => {
    expect(
      storyChangeLabel('qa.requirement.updated', { change: 'deleted' }),
    ).toBe('Story deleted');
    expect(storyChangeLabel('qa.requirement.updated', {})).toBeNull();
    expect(storyChangeLabel('qa.run.created', { change: 'added' })).toBeNull();
  });

  it('marks trouble only', () => {
    expect(isTrouble('qa.promotion.override_merged', {})).toBe(true);
    expect(isTrouble('deployment_target_failed', {})).toBe(true);
    expect(isTrouble('github.push', { forced: true })).toBe(true);
    expect(isTrouble('qa.item.status_changed', { toStatus: 'failed' })).toBe(
      true,
    );
    expect(isTrouble('qa.item.status_changed', { toStatus: 'passed' })).toBe(
      false,
    );
  });
});

describe('days', () => {
  it('groups neighbours under Today, Yesterday or the date', () => {
    const now = new Date(2026, 11, 25, 12);
    const at = (day: number, hour: number, year = 2026) => ({
      createdAt: new Date(year, 11, day, hour).toISOString(),
    });
    const days = auditDays(
      [at(25, 9), at(25, 8), at(24, 9), at(1, 9), at(1, 9, 2025)],
      now,
      'en-US',
    );
    expect(days.map(({ label, rows }) => [label, rows.length])).toEqual([
      ['Today', 2],
      ['Yesterday', 1],
      ['Tuesday, December 1', 1],
      ['Monday, December 1, 2025', 1],
    ]);
    expect(auditClock(at(25, 9).createdAt, 'en-GB')).toBe('09:00');
    expect(auditClock('nope')).toBe('');
  });
});

describe('filters', () => {
  it('sends only what is set, with a day as its local midnight', () => {
    const now = new Date(2026, 11, 25, 12);
    expect(auditRequest(NO_AUDIT_FILTERS, 50, now)).toEqual({ limit: 50 });
    const filters = {
      ...NO_AUDIT_FILTERS,
      category: 'release',
      when: 'week',
      search: ' card ',
    } as const;
    expect(auditRequest(filters, 50, now)).toEqual({
      limit: 50,
      category: 'release',
      since: new Date(2026, 11, 19).toISOString(),
      search: 'card',
    });
    expect(activeAuditFilters(filters)).toBe(2);
  });
});

describe('the export', () => {
  const row = {
    createdAt: '2026-12-25T01:00:00Z',
    actor: 'ana',
    label: 'Story moved',
    detail: '=HYPERLINK("x")',
    repository: null,
    scope: 'project',
  } as AuditRow;

  it('quotes every cell and keeps a formula from running', () => {
    const lines = auditCsv([row]).split('\r\n');
    expect(lines[0]).toContain('"When","Who","What"');
    expect(lines[1]).toBe(
      '"2026-12-25T01:00:00Z","ana","Story moved","\'=HYPERLINK(""x"")","","AlphaCI"',
    );
  });

  it('names the file after the Project and the day', () => {
    const now = new Date('2026-12-25T01:00:00Z');
    expect(auditFileName('Acme/Shop Web', now)).toBe(
      'acme-shop-web-audit-2026-12-25.csv',
    );
    expect(auditFileName('!!', now)).toBe('project-audit-2026-12-25.csv');
  });
});
