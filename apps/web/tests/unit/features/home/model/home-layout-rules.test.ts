import {
  homeBlockState,
  homeLayoutFor,
  homeMetricsLoading,
} from '../../../../../src/features/home/model/home-layout-rules';
import type { HomeSectionStates } from '../../../../../src/features/home/model/home-persona-types';
import type { AppRole } from '../../../../../src/features/home/model/home-types';

type Row = [AppRole | undefined, boolean, string, string[], string[], string[]];

const TABLE: Row[] = [
  [
    'member',
    true,
    'developer',
    ['returned', 'in-progress', 'failing-runs', 'success-rate'],
    ['returned-by-qa', 'board', 'scoped-runs'],
    ['my-work'],
  ],
  [
    'member',
    false,
    'developer',
    ['repositories', 'running', 'failing-runs', 'success-rate'],
    ['scoped-runs', 'branch-health'],
    ['my-work'],
  ],
  [
    'qa',
    true,
    'qa',
    [
      'in-verification',
      'pending-items',
      'failed-or-blocked',
      'ready-for-retest',
      'uat-pass-rate',
    ],
    ['projects-in-verification', 'board', 'uat-automation'],
    ['ready-for-retest', 'defects'],
  ],
  ['qa', false, 'team', [], [], []],
  [
    'lead',
    true,
    'product-owner',
    [
      'need-attention',
      'awaiting-promotion',
      'failing-branches',
      'success-rate',
    ],
    ['next-steps', 'project-status'],
    ['latest-runs'],
  ],
  [
    'lead',
    false,
    'product-owner',
    ['need-attention', 'running', 'failing-branches', 'success-rate'],
    ['next-steps', 'project-status'],
    ['latest-runs'],
  ],
  [
    'admin',
    true,
    'product-owner',
    [
      'need-attention',
      'awaiting-promotion',
      'failing-branches',
      'success-rate',
    ],
    ['next-steps', 'project-status'],
    ['latest-runs'],
  ],
  [undefined, true, 'team', [], [], []],
];

describe('homeLayoutFor (role table)', () => {
  it.each(TABLE)(
    '%s, QA %s: the %s Home',
    (appRole, qa, persona, metrics, main, side) => {
      const layout = homeLayoutFor({ appRole, qaChecklistsEnabled: qa });
      expect(layout.persona).toBe(persona);
      expect(layout.metrics).toEqual(metrics);
      expect(layout.main).toEqual(main);
      expect(layout.side).toEqual(side);
    },
  );

  it("keeps every role's Home within one screen's budget", () => {
    for (const [appRole, qa] of TABLE) {
      const layout = homeLayoutFor({ appRole, qaChecklistsEnabled: qa });
      expect(layout.metrics.length).toBeLessThanOrEqual(5);
      expect(layout.main.length).toBeLessThanOrEqual(3);
      expect(layout.side.length).toBeLessThanOrEqual(2);
    }
  });

  it('drops the QA blocks, and the QA read, with the capability off', () => {
    for (const appRole of ['member', 'lead', 'admin'] as const) {
      const on = homeLayoutFor({ appRole, qaChecklistsEnabled: true });
      const off = homeLayoutFor({ appRole, qaChecklistsEnabled: false });
      expect([on.qa, on.needs.qaOverview]).toEqual([true, true]);
      expect([off.qa, off.needs.qaOverview]).toEqual([false, false]);
    }
  });

  it('reads only what each Home shows: the team walk and Activity for the team dashboard alone', () => {
    expect(
      homeLayoutFor({ appRole: 'member', qaChecklistsEnabled: true }).needs,
    ).toEqual({
      history: false,
      workspace: false,
      folders: true,
      qaOverview: true,
    });
    expect(
      homeLayoutFor({ appRole: 'qa', qaChecklistsEnabled: true }).needs
        .workspace,
    ).toBe(false);
    expect(
      homeLayoutFor({ appRole: 'lead', qaChecklistsEnabled: true }).needs,
    ).toEqual({
      history: true,
      workspace: false,
      folders: true,
      qaOverview: true,
    });
    expect(
      homeLayoutFor({ appRole: undefined, qaChecklistsEnabled: true }).needs,
    ).toEqual({
      history: true,
      workspace: true,
      folders: false,
      qaOverview: false,
    });
  });
});

describe('block states', () => {
  const ready = { status: 'ready' as const, error: null };
  const states = (
    overrides: Partial<HomeSectionStates> = {},
  ): HomeSectionStates => ({
    projects: ready,
    runs: ready,
    folders: ready,
    qaOverview: ready,
    ...overrides,
  });

  it('waits on every source a block reads', () => {
    const loadingQa = states({
      qaOverview: { status: 'loading', error: null },
    });
    expect(homeBlockState('scoped-runs', loadingQa).loading).toBe(true);
    expect(homeBlockState('uat-automation', loadingQa).loading).toBe(false);
    expect(homeMetricsLoading(loadingQa)).toBe(true);
    expect(homeMetricsLoading(states())).toBe(false);
  });

  it('fails a block only on its own source', () => {
    const qaFailed = states({
      qaOverview: { status: 'error', error: 'Could not load QA progress.' },
    });
    expect(homeBlockState('returned-by-qa', qaFailed).error).toBe(
      'Could not load QA progress.',
    );
    expect(homeBlockState('scoped-runs', qaFailed).error).toBeNull();
    expect(homeBlockState('my-work', qaFailed).error).toBeNull();
  });
});
