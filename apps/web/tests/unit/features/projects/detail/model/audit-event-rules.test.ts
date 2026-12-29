import {
  appendAuditPage,
  auditEmptyMessage,
  auditPushCommits,
  auditRelativeTime,
  auditSyncButtonLabel,
  auditSyncLine,
  normalizeAuditPage,
  pushCommitsToggleLabel,
} from '../../../../../../src/features/projects/detail/model/audit-event-rules';

import { auditEventLabel } from '../../../../../../src/features/projects/detail/model/audit-label-rules';
import type { ProjectAuditEvent } from '../../../../../../src/shared/api/contracts';

const NOW = Date.parse('2026-10-02T12:00:00.000Z');

function wire(overrides: Partial<ProjectAuditEvent> = {}): ProjectAuditEvent {
  return {
    id: 'ev-1',
    eventCode: 'pull_request_merged',
    message: 'Merged pull request #12 into dev.',
    actorUserId: 'u-1',
    actorLogin: 'ana',
    metadata: {},
    createdAt: '2026-10-02T11:55:00.123456+00:00',
    scope: 'repository',
    ...overrides,
  };
}

describe('auditEventLabel', () => {
  it.each([
    ['project_created', 'Repository created'],
    ['project_branch_protection_applied', 'Branches protected'],
    ['project_pipeline_owners_applied', 'Pipeline review turned on'],
    ['deployment_target_created', 'Hosting service added'],
    ['deployment_target_failed', 'Hosting service setup failed'],
    ['env_vars_provisioned', 'Environment variables set'],
    ['project_github_repo_deleted', 'GitHub repository deleted'],
    ['project_sonar_project_deleted', 'SonarCloud project deleted'],
    ['deployment_provider_resources_deleted', 'Hosting resources deleted'],
    ['pull_request_created', 'Pull request opened'],
    ['pull_request_merged', 'Pull request merged'],
    ['workflow_pr_created', 'Workflow update pull request opened'],
    ['qa.run.created', 'QA testing started'],
    ['qa.item.status_changed', 'QA result changed'],
    ['qa.automation.dispatched', 'Automated tests started'],
    ['qa.promotion.merged', 'Merged to main'],
    ['qa.requirement.created', 'Requirement added'],
    ['qa.requirement.updated', 'Requirement updated'],
    ['qa.requirement.archived', 'Requirement archived'],
    ['qa.requirement.progress_changed', 'Story progress changed'],
    ['qa.checklist.shared', 'Checklist shared'],
    ['hierarchy.delivery_project.created', 'Project created'],
  ])('labels %s', (code, label) => {
    expect(auditEventLabel(code, 'server text')).toBe(label);
  });

  it('does not call pipeline review turned on when GitHub refused it', () => {
    expect(
      auditEventLabel('project_pipeline_owners_unavailable', 'server text'),
    ).toBe('Pipeline review not available');
    expect(
      auditEventLabel(
        'project_pipeline_owners_applied',
        'Workflow changes are not review-gated: Upgrade to GitHub Pro',
      ),
    ).toBe('Pipeline review not available');
  });

  it('labels an unknown code of a known family by its family', () => {
    expect(auditEventLabel('qa.checklist.renamed', 'x')).toBe(
      'Checklist changed',
    );
    expect(auditEventLabel('hierarchy.delivery_project.restored', 'x')).toBe(
      'Project changed',
    );
  });

  it("falls back to the server's message, then to the code in words", () => {
    expect(
      auditEventLabel('billing_plan_changed', 'Plan changed to Team.'),
    ).toBe('Plan changed to Team.');
    expect(auditEventLabel('billing_plan_changed', '  ')).toBe(
      'Billing plan changed',
    );
    expect(auditEventLabel('billing_plan_changed', null)).toBe(
      'Billing plan changed',
    );
  });
});

describe('auditRelativeTime', () => {
  it.each([
    ['2026-10-02T11:59:40.000Z', 'just now'],
    ['2026-10-02T11:55:00.123456+00:00', '4m ago'],
    ['2026-10-02T09:00:00.000Z', '3h ago'],
    ['2026-09-29T12:00:00.000Z', '3d ago'],
    ['not a date', ''],
  ])('%s -> %p', (iso, expected) => {
    expect(auditRelativeTime(iso, NOW)).toBe(expected);
  });
});

describe('normalizeAuditPage', () => {
  it('reads a full page', () => {
    const page = normalizeAuditPage({
      enabled: true,
      items: [wire()],
      next: '2026-10-02T11:55:00.123456+00:00',
    });
    expect(page.enabled).toBe(true);
    expect(page.next).toBe('2026-10-02T11:55:00.123456+00:00');
    expect(page.items).toEqual([
      {
        id: 'ev-1',
        eventCode: 'pull_request_merged',
        action: 'Merged',
        tone: 'code',
        title: 'Pull request',
        detail: null,
        reference: null,
        actorId: 'u-1',
        actorLogin: 'ana',
        actorRole: null,
        createdAt: '2026-10-02T11:55:00.123456+00:00',
        scope: 'repository',
        restored: false,
        commits: [],
        moreCommits: 0,
      },
    ]);
    expect(page.githubSync).toBeNull();
  });

  it('tags Project-scoped and restored rows', () => {
    const [row] = normalizeAuditPage({
      enabled: true,
      items: [
        wire({
          scope: 'project',
          eventCode: 'qa.requirement.created',
          metadata: { backfilledFromOutbox: true },
        }),
      ],
      next: null,
    }).items;
    expect(row.scope).toBe('project');
    expect(row.restored).toBe(true);
  });
});

describe('appendAuditPage', () => {
  it('adds older rows after the shown ones, skipping repeats, and moves the cursor', () => {
    const first = normalizeAuditPage({
      enabled: true,
      items: [wire({ id: 'a' }), wire({ id: 'b' })],
      next: 'c1',
    });
    const second = normalizeAuditPage({
      enabled: true,
      items: [wire({ id: 'b' }), wire({ id: 'c' })],
      next: null,
    });
    const merged = appendAuditPage(first, second);
    expect(merged.items.map((row) => row.id)).toEqual(['a', 'b', 'c']);
    expect(merged.next).toBeNull();
  });
});

describe('auditEmptyMessage', () => {
  it('says whether recording is off or there is simply nothing yet', () => {
    expect(auditEmptyMessage(false)).toBe(
      'Audit recording is turned off for this deployment.',
    );
    expect(auditEmptyMessage(true)).toBe('No activity recorded yet.');
    expect(auditEmptyMessage(true, true)).toBe(
      'Nothing matches these filters.',
    );
  });
});

describe('GitHub codes nobody listed', () => {
  it('get a family label', () => {
    expect(auditEventLabel('github.pull_request.labeled', null)).toBe(
      'Pull request activity on GitHub',
    );
    expect(auditEventLabel('github.release.published', null)).toBe(
      'GitHub activity',
    );
  });
});

describe('auditPushCommits', () => {
  it('reads the listed commits, dropping ones without a SHA', () => {
    expect(
      auditPushCommits({
        commits: [
          {
            sha: 'a'.repeat(40),
            message: 'Add checkout\n\nbody',
            authorName: 'Ana',
          },
          { message: 'no sha' },
          'junk',
        ],
      }),
    ).toEqual([
      { sha: 'a'.repeat(40), shortSha: 'aaaaaaa', title: 'Add checkout' },
    ]);
    expect(auditPushCommits({ commits: 'nope' })).toEqual([]);
    expect(auditPushCommits({})).toEqual([]);
  });
});

describe('normalizeAuditPage: GitHub activity', () => {
  it('labels a push from its metadata, takes the GitHub login, lists its commits and counts the unlisted', () => {
    const [row] = normalizeAuditPage({
      enabled: true,
      items: [
        wire({
          eventCode: 'github.push',
          message: 'ana pushed to dev',
          actorLogin: null,
          scope: 'github',
          metadata: {
            branch: 'dev',
            size: 3,
            forced: false,
            githubLogin: 'ana-gh',
            commits: [
              { sha: 'a'.repeat(40), message: 'One' },
              { sha: 'b'.repeat(40), message: 'Two' },
            ],
          },
        }),
      ],
      next: null,
    }).items;
    expect(row).toMatchObject({
      action: 'Pushed',
      title: '3 commits to dev',
      actorLogin: 'ana-gh',
      scope: 'github',
      moreCommits: 1,
    });
    expect(row.commits.map((commit) => commit.title)).toEqual(['One', 'Two']);
  });

  it('prefers actorLogin over metadata.githubLogin', () => {
    const [row] = normalizeAuditPage({
      enabled: true,
      items: [
        wire({
          eventCode: 'github.pull_request.opened',
          scope: 'github',
          metadata: { number: 4, githubLogin: 'other' },
        }),
      ],
      next: null,
    }).items;
    expect(row.actorLogin).toBe('ana');
    expect(row.commits).toEqual([]);
  });

  it("keeps the first page's sync state when an older page has none", () => {
    const first = normalizeAuditPage({
      enabled: true,
      items: [wire({ id: 'a' })],
      next: 'c',
      githubSync: { status: 'ok', syncedAt: null },
    });
    const second = normalizeAuditPage({
      enabled: true,
      items: [wire({ id: 'b' })],
      next: null,
    });
    expect(appendAuditPage(first, second).githubSync).toEqual({
      status: 'ok',
      syncedAt: null,
    });
  });
});

describe('auditSyncLine', () => {
  it('says when GitHub activity was synced', () => {
    expect(
      auditSyncLine({ status: 'ok', syncedAt: '2026-10-02T11:58:00Z' }, NOW),
    ).toEqual({ tone: 'ok', text: 'GitHub activity synced 2m ago' });
    expect(
      auditSyncLine({ status: 'ok', syncedAt: '2026-10-02T11:59:50Z' }, NOW)
        ?.text,
    ).toBe('GitHub activity synced just now');
    expect(auditSyncLine({ status: 'ok', syncedAt: null }, NOW)?.text).toBe(
      'GitHub activity synced',
    );
  });

  it('says GitHub could not be reached when the last read did not land', () => {
    expect(auditSyncLine({ status: 'failed', syncedAt: null }, NOW)).toEqual({
      tone: 'warning',
      text: "Couldn't reach GitHub just now — showing what was saved",
    });
    expect(
      auditSyncLine(
        { status: 'failed', syncedAt: '2026-10-02T09:00:00Z' },
        NOW,
      ),
    ).toEqual({
      tone: 'warning',
      text: "Couldn't reach GitHub just now — showing what was saved (last synced 3h ago)",
    });
  });

  it('says a stale read is still running, in a neutral tone, not that GitHub failed', () => {
    expect(auditSyncLine({ status: 'stale', syncedAt: null }, NOW)).toEqual({
      tone: 'pending',
      text: 'Reading GitHub activity… showing what was saved for now',
    });
    expect(
      auditSyncLine({ status: 'stale', syncedAt: '2026-10-02T09:00:00Z' }, NOW),
    ).toEqual({
      tone: 'pending',
      text: 'Reading GitHub activity… showing what was saved for now (last synced 3h ago)',
    });
  });

  it('draws no line without a sync state', () => {
    expect(auditSyncLine(null, NOW)).toBeNull();
  });

  it('labels the sync button', () => {
    expect(auditSyncButtonLabel(false)).toBe('Sync now');
    expect(auditSyncButtonLabel(true)).toBe('Syncing...');
  });
});

describe('the push disclosure', () => {
  it('offers to show the commits, then to hide them', () => {
    expect(pushCommitsToggleLabel(false)).toBe('Show commits');
    expect(pushCommitsToggleLabel(true)).toBe('Hide commits');
  });
});
