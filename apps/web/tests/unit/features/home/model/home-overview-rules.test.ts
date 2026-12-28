import {
  combinedCells,
  finishedRunsLine,
  homeRowsFor,
  nextSteps,
  projectStage,
  runHealthLine,
  storyProgress,
  streakLabel,
} from '../../../../../src/features/home/model/home-overview-rules';
import { computeRunStats } from '../../../../../src/features/home/model/home-rules';
import {
  NO_DEVELOPERS_REASON,
  NO_FEATURES_REASON,
} from '../../../../../src/features/home/model/home-work-rules';
import {
  FOLDERS,
  LOYALTY,
  PAY,
  PROVISIONED,
  RUNS,
  SHOP,
  requirementSummary,
  run,
} from '../home-persona-fixtures';

const NO_PRODUCTION = { mode: 'full' as const, ready: [], open: [] };
const NO_REPOSITORIES = { folders: [], projects: [] };

describe('nextSteps', () => {
  const attention = (reasons: string[]) => ({
    deliveryProjectId: 'dp-1',
    name: 'Shop',
    reasons,
    href: '/groups/ws-1/delivery-projects/dp-1',
  });
  const steps = (reasons: string[]) =>
    nextSteps({
      ...NO_REPOSITORIES,
      branchHealth: [],
      production: NO_PRODUCTION,
      needsAttention: [attention(reasons)],
      groupId: 'ws-1',
    });

  it('sends a missing Developer to the members section, and Features first', () => {
    expect(steps([NO_DEVELOPERS_REASON])[0]).toMatchObject({
      summary: 'No Developers',
      action: 'Add Developers',
      href: '/groups/ws-1/delivery-projects/dp-1#members',
    });
    expect(steps([NO_FEATURES_REASON, NO_DEVELOPERS_REASON])[0]).toMatchObject({
      action: 'Add Features',
      href: '/groups/ws-1/delivery-projects/dp-1',
    });
  });

  it('names every failing branch of a repository once', () => {
    const [step, ...rest] = nextSteps({
      ...NO_REPOSITORIES,
      branchHealth: [
        {
          repoFullName: 'acme/api',
          cells: { dev: 'failure', uat: 'failure', main: 'success' },
          failureStreak: 3,
          href: null,
        },
      ],
      production: NO_PRODUCTION,
      needsAttention: [],
      groupId: 'ws-1',
    });
    expect(rest).toEqual([]);
    expect(step).toMatchObject({
      title: 'api',
      summary: 'dev and uat failed',
      detail: 'The latest run on dev and uat failed · Last 3 runs failed',
      href: '/runs',
    });
  });

  it('sends a repository with a health problem to its findings, and leaves out healthy and unfiled ones', () => {
    const [healthy, broken, unfiled] = PROVISIONED;
    const problem = { healthProblems: ['ci_api_url_stale'] };
    const [step, ...rest] = nextSteps({
      branchHealth: [],
      production: NO_PRODUCTION,
      needsAttention: [],
      groupId: 'ws-1',
      folders: FOLDERS,
      projects: [
        { ...healthy!, id: 'p-shop-be' },
        { ...broken!, id: 'p-shop-fe', ...problem },
        { ...unfiled!, id: 'p-elsewhere', ...problem },
      ],
    });
    expect(rest).toEqual([]);
    expect(step).toMatchObject({
      kind: 'health',
      title: 'shop-fe',
      summary: 'CI points at an old AlphaCI address',
      href: '/projects/p-shop-fe#settings',
    });
  });
});

describe('projectStage', () => {
  const [shop, pay] = FOLDERS;
  const signedOff = (
    verdict: 'APPROVED' | 'CONDITIONAL' | 'REJECTED',
    merged = 1,
    total = 1,
  ) => ({
    ...PAY,
    latestRun: { ...PAY.latestRun!, verdict },
    promotion: {
      mergedRepositories: merged,
      totalRepositories: total,
      lastMergedAt: null,
    },
  });

  it.each([
    ['no QA read', undefined, undefined],
    ['an open QA run', SHOP, 'In QA'],
    ['signed off, not merged', PAY, 'Ready to ship'],
    ['signed off and merged', signedOff('APPROVED'), 'Shipped'],
    [
      'signed off with no repository',
      signedOff('APPROVED', 0, 0),
      'Signed off',
    ],
    ['conditional', signedOff('CONDITIONAL'), 'Passed with conditions'],
    ['rejected', signedOff('REJECTED'), 'Changes needed'],
    [
      'a delivered iteration',
      {
        ...SHOP,
        iteration: {
          number: 1,
          status: 'delivered' as const,
          deliveredAt: null,
        },
      },
      'Delivered',
    ],
    ['work with no QA run', { ...SHOP, latestRun: null }, 'In development'],
  ])('%s', (_, project, label) => {
    expect(projectStage(shop, project)?.label).toBe(label);
  });

  it('is setting up until it has Features, a repository and a Developer', () => {
    const quiet = { ...LOYALTY, latestRun: null };
    expect(projectStage(pay, quiet)?.label).toBe('Setting up');
    expect(projectStage({ ...shop, repositories: [] }, quiet)?.label).toBe(
      'Setting up',
    );
    const nobody = {
      ...quiet,
      counts: { ...quiet.counts, members: { developer: 0, qa: 1 } },
    };
    expect(projectStage(shop, nobody)?.label).toBe('Setting up');
  });
});

describe('storyProgress', () => {
  it('counts live stories only', () => {
    expect(storyProgress(SHOP)).toEqual({ done: 3, total: 5 });
    expect(storyProgress(LOYALTY)).toBeNull();
    expect(
      storyProgress({
        ...LOYALTY,
        requirements: [requirementSummary(null, { kind: 'system' })],
      }),
    ).toBeNull();
  });
});

describe('combinedCells', () => {
  const row = (
    dev: 'success' | 'failure' | 'running' | 'none',
    uat: 'success' | 'none' = 'none',
  ) => ({
    repoFullName: 'acme/x',
    cells: { dev, uat, main: 'none' as const },
    failureStreak: 0,
    href: null,
  });

  it('shows the worst result of the repositories on each branch', () => {
    expect(
      combinedCells([
        row('success', 'success'),
        row('failure'),
        row('running'),
      ]),
    ).toEqual({ dev: 'failure', uat: 'success', main: 'none' });
  });

  it('is empty with no run on any branch', () => {
    expect(combinedCells([row('none')])).toBeNull();
    expect(combinedCells([])).toBeNull();
  });
});

describe('homeRowsFor', () => {
  it('shows more rows in a taller window', () => {
    expect([650, 720, 850, 1000].map(homeRowsFor)).toEqual([
      { third: 2, few: 3, many: 5 },
      { third: 3, few: 4, many: 6 },
      { third: 3, few: 4, many: 6 },
      { third: 4, few: 5, many: 8 },
    ]);
  });
});

describe('run lines', () => {
  it('says the recent runs in words', () => {
    expect(finishedRunsLine(computeRunStats([]))).toBe('No finished runs yet');
    expect(runHealthLine(computeRunStats(RUNS))).toBe(
      '3 of the last 6 finished runs passed. Verify is the stage that fails most.',
    );
    const failing = ['03', '02', '01'].map((day) =>
      run('api', 'dev', 'failure', `2026-10-${day}T00:00:00Z`),
    );
    expect(runHealthLine(computeRunStats(failing))).toBe(
      '0 of the last 3 finished runs passed. The last 3 runs all failed.',
    );
  });

  it('mentions a streak from the second failure', () => {
    expect(streakLabel(1)).toBeNull();
    expect(streakLabel(2)).toBe('Last 2 runs failed');
  });
});
