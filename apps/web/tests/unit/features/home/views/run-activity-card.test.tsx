import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { DashboardWorkspaceOverview } from '../../../../../src/features/home/dashboard/views/workspace-overview';
import { RunsBlock } from '../../../../../src/features/home/dashboard/views/pipeline-runs';
import type {
  GroupSummary,
  ProvisionedProject,
  RunGroup,
} from '../../../../../src/features/home/model/home-types';
import { computeRunStats } from '../../../../../src/features/home/model/home-rules';
import type { StageReport } from '../../../../../src/shared/api/contracts';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

const ESC = String.fromCharCode(27);

function stage(
  id: StageReport['stage'],
  status: StageReport['status'],
  title = '',
): StageReport {
  return {
    stage: id,
    status,
    runId: 7,
    friendlyMessages: title
      ? [{ severity: 'error', title, detail: '', hint: '' }]
      : [],
    githubRunUrl: 'https://github.com/acme/api/actions/runs/7',
    updatedAt: '2026-10-13T10:00:00Z',
    rawLogs: null,
    checks: [],
  };
}

const FAILED: RunGroup = {
  runId: 7,
  repoFullName: 'acme/api',
  branch: 'uat',
  commitSha: 'abcdef1234567',
  startedAt: '2026-10-13T10:00:00Z',
  overallStatus: 'failure',
  stages: [
    stage('access', 'success'),
    stage('quality', 'success'),
    stage('package', 'stalled'),
    stage('verify', 'failure', `${ESC}[31m2 browser tests failed${ESC}[39m`),
  ],
} as RunGroup;

let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

function mount(node: React.ReactNode): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(node));
  return container;
}

function runs(items: RunGroup[], projectIds = new Map<string, string>()) {
  return mount(
    <RunsBlock
      id="runs"
      title="Latest runs"
      stats={computeRunStats(items)}
      runs={items}
      emptyText="No runs yet."
      state={{ loading: false, error: null }}
      reduced
      order={1}
      projectIds={projectIds}
    />,
  );
}

describe('Home run rows', () => {
  it('shows why a failed run failed, without terminal colour codes', () => {
    const container = runs([FAILED]);
    const tip = container.querySelector('.home-line')?.getAttribute('title');
    expect(tip).toContain('Verify: 2 browser tests failed');
    expect(tip).not.toContain(ESC);
    expect(container.querySelector('[aria-label="Failed"]')).not.toBeNull();
  });

  it('shows no reason on a run that passed', () => {
    const container = runs([
      {
        ...FAILED,
        overallStatus: 'success',
        stages: [stage('access', 'success')],
      },
    ]);
    expect(container.querySelector('[aria-label="Passed"]')).not.toBeNull();
    expect(
      container.querySelector('.home-line')?.getAttribute('title'),
    ).not.toContain('Verify');
  });

  it("opens the run's Project on its Pipeline tab, or the runs page when the repository is unknown", () => {
    const row = (container: HTMLElement) =>
      container.querySelector('.home-line')?.getAttribute('href');
    expect(row(runs([FAILED], new Map([['acme/api', 'p1']])))).toBe(
      '/projects/p1#pipeline',
    );
    expect(row(runs([FAILED]))).toBe('/runs');
  });

  it("links the team dashboard's runs to the Project from the projects list, never to GitHub", () => {
    const project = {
      id: 'p1',
      repoFullName: 'acme/API',
      serviceName: 'api',
      status: 'provisioned',
    } as unknown as ProvisionedProject;
    const container = mount(
      <DashboardWorkspaceOverview
        group={
          {
            id: 'g1',
            name: 'Kitchen',
            role: 'member',
          } as unknown as GroupSummary
        }
        portfolio={[]}
        assignments={[]}
        projects={[project]}
        runs={[FAILED]}
        workflowHistoryCount={0}
        loading={false}
        reduced
      />,
    );
    const card = container.querySelector('.home-line');
    expect(card?.getAttribute('href')).toBe('/projects/p1#pipeline');
    const hrefs = [...container.querySelectorAll('a')].map(
      (a) => a.getAttribute('href') ?? '',
    );
    const hosts = hrefs.map(
      (href) => new URL(href, 'https://alphaci.test').hostname,
    );
    expect(
      hosts.some(
        (host) => host === 'github.com' || host.endsWith('.github.com'),
      ),
    ).toBe(false);
  });
});
