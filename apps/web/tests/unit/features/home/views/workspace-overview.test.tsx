import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { DashboardWorkspaceOverview } from '../../../../../src/features/home/dashboard/views/workspace-overview';
import type {
  GroupSummary,
  ProvisionedProject,
} from '../../../../../src/features/home/model/home-types';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

const GROUP = {
  id: 'g1',
  name: 'Kitchen',
  role: 'member',
} as unknown as GroupSummary;
const PROJECT = {
  id: 'p1',
  repoFullName: 'acme/api',
  serviceName: 'api',
  status: 'provisioned',
} as unknown as ProvisionedProject;

let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

function render(projects: ProvisionedProject[] = [PROJECT]): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <DashboardWorkspaceOverview
        group={GROUP}
        portfolio={[]}
        assignments={[]}
        projects={projects}
        runs={[]}
        workflowHistoryCount={0}
        loading={false}
        reduced
        shortcuts={['create-project', 'projects', 'runs']}
      />,
    ),
  );
  return container;
}

describe('Home team overview', () => {
  it('shows no Activity rail and no link to the activity page', () => {
    const container = render();
    expect(
      [...container.querySelectorAll('a')].some(
        (a) => a.getAttribute('href') === '/groups/g1/activity',
      ),
    ).toBe(false);
    expect(container.querySelector('#recent-activity-title')).toBeNull();
  });
});

describe('Home empty team', () => {
  it('shows the get-started journey for a team with no projects', () => {
    const container = render([]);
    expect(container.querySelector('.dashboard-flow--empty')).not.toBeNull();
  });
});
