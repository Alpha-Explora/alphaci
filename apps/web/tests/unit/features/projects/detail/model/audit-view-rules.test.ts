import {
  auditAction,
  auditReference,
} from '../../../../../../src/features/projects/detail/model/audit-action-rules';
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
import {
  auditActor,
  auditClock,
  auditDate,
} from '../../../../../../src/features/projects/detail/model/audit-person-rules';

const STORY = 'Pay with a saved card';
const ANA = {
  id: 'u-1',
  login: 'ana',
  avatarUrl: 'https://example.com/ana.png',
  role: 'qa',
} as const;

function event(
  eventCode: string,
  metadata: Record<string, unknown> = {},
  over: Record<string, unknown> = {},
) {
  return { eventCode, message: '', metadata, subject: null, ...over };
}

describe('auditAction', () => {
  it.each([
    [
      'qa.requirement.progress_changed',
      { from: 'in_progress', to: 'done' },
      'Sent to QA',
      'progress',
      'In progress to In QA',
    ],
    [
      'qa.requirement.progress_changed',
      { from: 'done', to: 'todo' },
      'Moved',
      'plain',
      'In QA to To do',
    ],
    [
      'qa.item.status_changed',
      { fromStatus: 'pending', toStatus: 'failed' },
      'QA failed',
      'bad',
      'Not tested to Failed',
    ],
    [
      'qa.item.status_changed',
      { fromStatus: 'failed', toStatus: 'passed' },
      'QA passed',
      'good',
      'Failed to Passed',
    ],
    [
      'project.story.moved',
      { fromColumn: 'Doing', toColumn: 'Review' },
      'Moved',
      'plain',
      'Doing to Review',
    ],
    [
      'project.story.assigned',
      { toAssignee: 'ana' },
      'Assigned',
      'plain',
      'to ana',
    ],
    [
      'project.story.assigned',
      { toAssignee: null },
      'Assigned',
      'plain',
      'to nobody',
    ],
    [
      'qa.requirement.updated',
      { change: 'scheduled', dueDate: '2026-12-30', priority: 'high' },
      'Rescheduled',
      'plain',
      'due 2026-12-30, high priority',
    ],
    [
      'qa.requirement.updated',
      { change: 'scheduled', dueDate: null },
      'Rescheduled',
      'plain',
      'no due date',
    ],
    [
      'qa.requirement.updated',
      { change: 'deleted' },
      'Story deleted',
      'plain',
      null,
    ],
  ])(
    'says what happened to a story: %s %j',
    (code, metadata, action, tone, detail) => {
      expect(auditAction(event(code, metadata, { subject: STORY }))).toEqual({
        action,
        tone,
        title: STORY,
        detail,
      });
    },
  );

  it.each([
    [
      'github.push',
      { branch: 'dev', size: 3 },
      'Pushed',
      '3 commits to dev',
      null,
    ],
    ['github.push', { branch: 'main', size: 0 }, 'Pushed', 'main', null],
    [
      'github.push',
      { branch: 'uat', commits: [{}], forced: true },
      'Force-pushed',
      '1 commit to uat',
      null,
    ],
    ['github.push', {}, 'Pushed', null, null],
    [
      'github.pull_request.merged',
      { number: 4, title: 'Checkout', base: 'uat' },
      'Merged',
      'Checkout',
      'into uat',
    ],
    [
      'github.pull_request.reviewed',
      { number: 4, state: 'CHANGES_REQUESTED' },
      'Reviewed',
      'Pull request',
      'changes requested',
    ],
    [
      'pull_request_created',
      { pullRequestNumber: 4, base: 'dev' },
      'Opened',
      'Pull request',
      'into dev',
    ],
    [
      'github.branch.deleted',
      { ref: 'refs/heads/feature/x' },
      'Branch deleted',
      'feature/x',
      null,
    ],
    ['github.tag.created', { ref: 'v1.2.0' }, 'Tag created', 'v1.2.0', null],
  ])(
    'says what happened to the code: %s %j',
    (code, metadata, action, title, detail) => {
      expect(auditAction(event(code, metadata))).toMatchObject({
        action,
        title,
        detail,
      });
    },
  );

  it('gives a sign-off its verdict', () => {
    const signed = (verdict?: string) =>
      auditAction(
        event(
          'qa.run.signed_off',
          { verdict },
          {
            message: 'QA run for Project "Shop": signed_off',
          },
        ),
      );
    expect(signed('APPROVED')).toMatchObject({
      action: 'Approved',
      tone: 'good',
      title: 'QA testing',
    });
    expect(signed('CONDITIONAL').action).toBe('Approved with conditions');
    expect(signed('REJECTED')).toMatchObject({
      action: 'Rejected',
      tone: 'bad',
    });
    expect(signed().action).toBe('Signed off');
  });

  it('shows why a check was skipped, never a code', () => {
    const skipped = (reason: string) =>
      auditAction(
        event(
          'qa.promotion.override_merged',
          { reason },
          { message: 'uat merged to main' },
        ),
      );
    expect(skipped('Hotfix for the outage')).toEqual({
      action: 'Released, checks skipped',
      tone: 'bad',
      title: 'uat merged to main',
      detail: 'Reason: Hotfix for the outage',
    });
    expect(skipped('po_rejected').detail).toBeNull();
  });

  it('labels every other event, with its message once', () => {
    expect(
      auditAction(event('env_var_removed', {}, { message: 'API_URL removed' })),
    ).toEqual({
      action: 'Environment variable removed',
      tone: 'plain',
      title: 'API_URL removed',
      detail: null,
    });
    expect(
      auditAction(event('drift_detected', {}, { message: 'Drift detected' })),
    ).toMatchObject({ tone: 'bad', title: null });
    expect(auditAction(event('deployment_target_failed')).tone).toBe('bad');
    expect(
      auditAction(
        event(
          'qa.requirement.created',
          {},
          { message: 'QA requirement "Checkout" created' },
        ),
      ).title,
    ).toBe('Checkout');
    expect(
      auditAction(
        event(
          'qa.run.created',
          {},
          { message: 'QA run for Project "Shop": created' },
        ),
      ).title,
    ).toBeNull();
  });
});

describe('auditReference', () => {
  it('is the Feature of a story, then the pull request, the version or the repository', () => {
    const inApi = { repository: 'shop-api' };
    expect(
      auditReference(
        event(
          'qa.requirement.updated',
          {},
          {
            subject: STORY,
            message: 'QA requirement "Checkout" updated',
          },
        ),
      ),
    ).toBe('Checkout');
    expect(
      auditReference(
        event('project.story.moved', {
          itemTitle: STORY,
          featureName: 'Orders',
        }),
      ),
    ).toBe('Orders');
    expect(
      auditReference(
        event('github.pull_request.merged', { number: 48 }, inApi),
      ),
    ).toBe('shop-api #48');
    expect(
      auditReference(event('pull_request_merged', { pullRequestNumber: 5 })),
    ).toBe('#5');
    expect(
      auditReference(
        event(
          'qa.iteration.delivered',
          { number: 2, version: 'v1.2.0' },
          inApi,
        ),
      ),
    ).toBe('Version 1.2.0');
    expect(auditReference(event('drift_detected', {}, inApi))).toBe('shop-api');
    expect(auditReference(event('qa.run.created'))).toBeNull();
  });
});

describe('auditActor', () => {
  const row = {
    actorId: ANA.id,
    actorLogin: 'ana',
    actorRole: null,
    scope: 'project',
  } as const;

  it('shows the role held at the time, else the one held now', () => {
    expect(auditActor(row, [ANA])).toEqual({
      name: 'ana',
      role: 'QA Team',
      avatarUrl: ANA.avatarUrl,
    });
    expect(auditActor({ ...row, actorRole: 'lead' }, [ANA]).role).toBe(
      'Product owner',
    );
    expect(auditActor({ ...row, actorRole: 'nonsense' }, []).role).toBeNull();
  });

  it('names GitHub accounts AlphaCI does not know, and itself', () => {
    const nobody = { ...row, actorId: null };
    expect(
      auditActor({ ...nobody, actorLogin: 'ana-gh', scope: 'github' }, []),
    ).toEqual({ name: 'ana-gh', role: 'GitHub', avatarUrl: null });
    expect(auditActor({ ...nobody, actorLogin: null }, [])).toEqual({
      name: 'AlphaCI',
      role: 'System',
      avatarUrl: null,
    });
  });

  it('writes the date and the time apart', () => {
    const at = new Date(2026, 11, 25, 9).toISOString();
    expect(auditDate(at, 'en-US')).toBe('Dec 25, 2026');
    expect(auditClock(at, 'en-GB')).toBe('09:00');
    expect(auditDate('nope') + auditClock('nope')).toBe('');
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
  it('quotes every cell and keeps a formula from running', () => {
    const row = {
      createdAt: '2026-12-25T01:00:00Z',
      actorId: ANA.id,
      actorLogin: 'ana',
      actorRole: null,
      action: 'Moved',
      title: '=HYPERLINK("x")',
      detail: null,
      reference: 'Checkout',
      scope: 'project',
    } as AuditRow;
    const lines = auditCsv([row], [ANA]).split('\r\n');
    expect(lines[0]).toContain('"Date and time","User","Role","Action"');
    expect(lines[1]).toBe(
      '"2026-12-25T01:00:00Z","ana","QA Team","Moved","\'=HYPERLINK(""x"")","","Checkout","AlphaCI"',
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
