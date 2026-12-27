import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { PersonaOverview } from '../../../../../src/features/home/dashboard/views/persona-overview';
import { homeLayoutFor } from '../../../../../src/features/home/model/home-layout-rules';
import { buildPersonaDashboard } from '../../../../../src/features/home/model/home-persona-dashboard';
import type { HomeSectionStates } from '../../../../../src/features/home/model/home-persona-types';
import type {
  AppRole,
  ProjectFoldersSnapshot,
  ProvisionedProject,
  RunGroup,
  TeamQaOverview,
} from '../../../../../src/features/home/model/home-types';
import {
  LOYALTY,
  PAY,
  PROVISIONED,
  RUNS,
  SHOP,
  overview,
  snapshot,
} from '../home-persona-fixtures';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

const READY = { status: 'ready' as const, error: null };
const ALL_READY: HomeSectionStates = {
  projects: READY,
  runs: READY,
  folders: READY,
  qaOverview: READY,
};

let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

function render(
  appRole: AppRole,
  options: {
    qa?: boolean;
    overview?: TeamQaOverview | null;
    folders?: ProjectFoldersSnapshot | null;
    runs?: RunGroup[];
    projects?: ProvisionedProject[];
    states?: HomeSectionStates;
  } = {},
): HTMLElement {
  const layout = homeLayoutFor({
    appRole,
    qaChecklistsEnabled: options.qa ?? true,
  });
  const runs = options.runs ?? RUNS;
  const projects = options.projects ?? PROVISIONED;
  const data = buildPersonaDashboard({
    layout,
    groupId: 'ws-1',
    folders: options.folders === undefined ? snapshot() : options.folders,
    overview: options.overview === undefined ? overview() : options.overview,
    teamRuns: runs,
    projects,
  });
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <PersonaOverview
        layout={layout}
        data={data}
        states={options.states ?? ALL_READY}
        projects={projects}
        runs={runs}
        historyCount={0}
        reduced
      />,
    ),
  );
  return container;
}

function labels(node: Element): string[] {
  return [...node.querySelectorAll('[role="img"]')].map(
    (item) => item.getAttribute('aria-label') ?? '',
  );
}

function headings(container: HTMLElement): string[] {
  return [...container.querySelectorAll('.home-section h2')].map(
    (node) => node.textContent ?? '',
  );
}

function hrefs(container: HTMLElement): string[] {
  return [...container.querySelectorAll('a')].map(
    (anchor) => anchor.getAttribute('href') ?? '',
  );
}

function expectOnlyAlphaciLinks(container: HTMLElement) {
  for (const href of hrefs(container)) {
    expect(href.startsWith('/')).toBe(true);
    expect(href).not.toMatch(/github/i);
  }
}

describe('Developer Home', () => {
  it('shows returned items, the Board, my runs and my work', () => {
    const container = render('member');
    expect(headings(container)).toEqual([
      'Returned by QA',
      'Board',
      'My runs',
      'My work',
    ]);
    expect(container.querySelectorAll('.metric-cell')).toHaveLength(4);
    expect(hrefs(container)).toContain(
      '/groups/ws-1/delivery-projects/dp-shop',
    );
    expect(hrefs(container)).toContain(
      '/workflows?tab=setup&group=ws-1&project=dp-shop',
    );
    expectOnlyAlphaciLinks(container);
  });

  it('says when nothing came back from QA', () => {
    const container = render('member', {
      overview: overview([{ ...SHOP, requirements: [] }, PAY, LOYALTY]),
    });
    expect(
      container.querySelector('#returned-by-qa-title')?.closest('section')
        ?.textContent,
    ).toContain('All clear.');
  });

  it("falls back to the team's Projects, and says why", () => {
    const nobody = overview(
      [SHOP, PAY, LOYALTY].map((project) => ({
        ...project,
        viewerMembership: null,
      })),
    );
    const container = render('member', { overview: nobody });
    expect(headings(container)).toContain('Team Projects');
    expect(headings(container)).toContain('Team runs');
    expect(container.textContent).toContain(
      "Your Product owner hasn't added you to a Project yet.",
    );
    expect(container.textContent).toContain('Team Projects');
  });

  it("shows the QA block's own error, and keeps the rest", () => {
    const states = {
      ...ALL_READY,
      qaOverview: {
        status: 'error' as const,
        error: 'Could not load QA progress for this team.',
      },
    };
    const container = render('member', { overview: null, states });
    expect(container.querySelector('.home-block-error')?.textContent).toBe(
      'Could not load QA progress for this team.',
    );
    expect(container.querySelectorAll('.ops-spark')).toHaveLength(1);
  });

  it('waits in skeletons while its reads are in flight', () => {
    const loading = { status: 'loading' as const, error: null };
    const container = render('member', {
      states: { ...ALL_READY, folders: { ...READY }, qaOverview: loading },
    });
    expect(container.querySelectorAll('.home-skeleton').length).toBeGreaterThan(
      0,
    );
    expect(container.querySelector('.metric-cell-num')?.textContent).toBe('—');
  });

  it('waits calmly in an empty team', () => {
    const container = render('member', {
      folders: snapshot([]),
      overview: overview([]),
      projects: [],
      runs: [],
    });
    expect(container.textContent).toContain(
      'Waiting for your Product owner to create the first Project.',
    );
    expect(container.querySelector('.getstarted')).toBeNull();
  });
});

describe('QA Team Home', () => {
  it('shows Projects in verification, uat automation, re-tests and defects', () => {
    const container = render('qa');
    expect(headings(container)).toEqual([
      'Verification',
      'Board',
      'UAT runs',
      'Re-test',
      'Defects',
    ]);
    expect(hrefs(container)).toContain('/projects/p-pay-be#qa');
    expect(labels(container)).toContain('Passed 5');
    expect(labels(container)).toContain('Major 1, Unrated 1');
    expectOnlyAlphaciLinks(container);
  });

  it('waits calmly in an empty team', () => {
    const container = render('qa', {
      folders: snapshot([]),
      overview: overview([]),
      projects: [],
      runs: [],
    });
    expect(container.querySelector('.home-waiting')).not.toBeNull();
  });
});

describe('Product owner Home', () => {
  it('puts what to act on first, each with its own link', () => {
    const container = render('lead');
    expect(headings(container)).toEqual([
      'Needs attention',
      'Projects',
      'Latest runs',
    ]);
    const steps = [
      ...container
        .querySelector('#next-steps-title')!
        .closest('section')!
        .querySelectorAll('.home-line'),
    ];
    expect(steps.map((step) => step.getAttribute('href'))).toEqual([
      '/projects/p-shop-fe#pipeline',
      '/projects/p-pay-be#pipeline',
      '/projects/p-pay-be#po',
      '/groups/ws-1/delivery-projects/dp-pay',
    ]);
    expect(
      steps.map((step) => step.querySelector('small')?.textContent),
    ).toEqual([
      'dev failed',
      'uat failed',
      'Ready to ship',
      'No Features, No Developers',
    ]);
    expect(steps[2].getAttribute('title')).toContain('Review and merge');
    expect(hrefs(container)).toContain('/workflows?group=ws-1&new=project');
    expectOnlyAlphaciLinks(container);
  });

  it("shows every Project's Board as counts, and names each branch result", () => {
    const container = render('lead');
    const rows = [...container.querySelectorAll('.home-table tbody tr')];
    expect(rows.map((row) => labels(row))).toEqual([
      ['To do 1, In progress 1, In QA 2, Done 1', 'Failed', 'Passed', 'Passed'],
      ['Done 5', 'Running', 'Failed', 'No run'],
      ['No run', 'No run', 'No run'],
      ['No run', 'Passed', 'No run'],
    ]);
    expect(rows[2].textContent).toContain('No stories');
    expect(rows[3].textContent).toContain('Not in a Project');
    expect(rows[0].getAttribute('title')).toBe(
      'In QA · 3 failed · 1 blocked · 3 of 5 stories done',
    );
    expect(
      hrefs(container).filter((href) => href.endsWith('#board')),
    ).toHaveLength(2);
  });

  it('turns the pages of a long list in place', () => {
    const many = Array.from({ length: 8 }, (_, index) => ({
      ...snapshot().folders[2],
      deliveryProjectId: `dp-${index}`,
      name: `Project ${index}`,
    }));
    const container = render('lead', {
      folders: snapshot(many),
      overview: overview([]),
      runs: [],
    });
    const rows = () =>
      container.querySelectorAll('.home-table tbody tr').length;
    const pager = container.querySelector('[aria-label="Project pages"]')!;
    expect([rows(), pager.querySelector('span')?.textContent]).toEqual([
      6,
      '1 / 2',
    ]);
    const next = pager.querySelector<HTMLButtonElement>('[aria-label="Next"]')!;
    act(() => next.click());
    expect([rows(), next.disabled]).toEqual([2, true]);
  });

  it('says when nothing needs attention, and when no run exists', () => {
    const container = render('admin', {
      overview: overview([LOYALTY]),
      folders: snapshot([snapshot().folders[2]]),
      runs: [],
    });
    expect(container.textContent).toContain('All clear.');
    expect(container.textContent).toContain('Nothing is waiting on you');
    expect(container.textContent).toContain('No runs yet.');
  });

  it('never says all clear when the QA read failed', () => {
    const error = 'Could not load QA progress for this team.';
    const container = render('lead', {
      overview: null,
      runs: [],
      folders: snapshot([snapshot().folders[2]]),
      states: { ...ALL_READY, qaOverview: { status: 'error', error } },
    });
    expect(container.textContent).toContain(error);
    expect(container.textContent).not.toContain('All clear');
    expect(container.textContent).not.toContain('Nothing is waiting on you');
    expect(container.querySelector('.metric-cell-num')?.textContent).toBe('—');
  });

  it('keeps the same page, without boards, with the QA capability off', () => {
    const container = render('lead', { qa: false, overview: null });
    expect(headings(container)).toEqual([
      'Needs attention',
      'Projects',
      'Latest runs',
    ]);
    expect(container.querySelector('.home-table-board')).toBeNull();
  });

  it('shows no keyboard shortcuts', () => {
    expect(render('lead').querySelector('kbd')).toBeNull();
  });

  it('keeps the get-started journey for an empty team', () => {
    const container = render('lead', {
      folders: snapshot([]),
      overview: overview([]),
      projects: [],
      runs: [],
    });
    expect(container.querySelector('.getstarted')).not.toBeNull();
    expect(container.textContent).toContain('Developers add repositories');
  });
});
