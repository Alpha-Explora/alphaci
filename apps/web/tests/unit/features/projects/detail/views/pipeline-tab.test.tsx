import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { PipelineTab } from '../../../../../../src/features/projects/detail/views/pipeline-tab';
import { mobileBuildsApi } from '../../../../../../src/features/projects/mobile-builds/data/mobile-builds-api';
import type { PipelineView } from '../../../../../../src/features/projects/detail/model/project-detail-tab-rules';
import type { ProjectDetailTabsViewModel } from '../../../../../../src/features/projects/detail/view-models/use-project-detail-tabs-view-model';
import type { ProvisionedProject } from '../../../../../../src/shared/api/contracts';

jest.mock(
  '../../../../../../src/features/projects/detail/views/runs-tab',
  () => ({
    RunsTab: () => <p data-view="runs">runs list</p>,
  }),
);
jest.mock(
  '../../../../../../src/features/projects/detail/views/workflow-tab',
  () => ({
    WorkflowTab: () => <p data-view="configuration">workflow settings</p>,
  }),
);

const PROJECT = {
  id: 'p1',
  repoFullName: 'Org/shop-fe',
} as unknown as ProvisionedProject;

let root: Root | null = null;

function Harness({
  initial,
  available,
  templateId,
}: Readonly<{
  initial: PipelineView;
  available: boolean;
  templateId?: string;
}>) {
  const [pipelineView, setPipelineView] = useState(initial);
  const vm = {
    pipelineView,
    setPipelineView,
    pipelineConfigurationAvailable: available,
  } as unknown as ProjectDetailTabsViewModel;
  return (
    <PipelineTab
      project={{ ...PROJECT, templateId } as ProvisionedProject}
      vm={vm}
    />
  );
}

function render(
  initial: PipelineView = 'runs',
  available = true,
  templateId?: string,
): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <Harness
        initial={initial}
        available={available}
        templateId={templateId}
      />,
    ),
  );
  return container;
}

function shownView(container: HTMLElement): string | null {
  return (
    container.querySelector('[data-view]')?.getAttribute('data-view') ?? null
  );
}

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('PipelineTab', () => {
  it.each([
    ['ready', true, 'runs', false],
    ['missing', true, null, true],
    ['ready', false, null, true],
  ] as const)(
    'an imported repository with mobile builds %s (feature on: %s) shows %s',
    async (setup, mobileBuildsEnabled, view, notSetUp) => {
      jest.spyOn(mobileBuildsApi, 'list').mockResolvedValue({
        framework: 'expo',
        setup,
        setupPullRequestNumber: null,
        canSetUp: true,
        sourceBranch: null,
        branches: [],
        apps: [],
        otherWorkflows: [],
        builds: [],
        latestRun: null,
      });
      const container = document.createElement('div');
      document.body.appendChild(container);
      root = createRoot(container);
      await act(async () => {
        root!.render(
          <PipelineTab
            project={{ ...PROJECT, status: 'connected' }}
            vm={
              {
                pipelineView: 'configuration',
                pipelineConfigurationAvailable: true,
                mobileBuildsEnabled,
              } as unknown as ProjectDetailTabsViewModel
            }
          />,
        );
      });
      expect(shownView(container)).toBe(view);
      expect(container.textContent?.includes('Pipeline not set up')).toBe(
        notSetUp,
      );
    },
  );

  it('opens the runs list and lets users switch to Configuration', () => {
    const container = render();
    const panel = container.querySelector('#project-detail-panel-pipeline')!;
    expect(panel.getAttribute('role')).toBe('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe(
      'project-detail-tab-pipeline',
    );
    expect(container.querySelector('.pipeline-tab__head')).toBeNull();
    expect(container.querySelector('.pipeline-tab__hint')).toBeNull();
    expect(container.querySelector('[role=tablist]')).toBeNull();
    expect(shownView(container)).toBe('runs');
    const configuration = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Configuration',
    );
    act(() => configuration?.click());
    expect(shownView(container)).toBe('configuration');
  });

  it('keeps workflow settings available to a #workflow deep link', () => {
    const container = render('configuration');
    expect(shownView(container)).toBe('configuration');
    expect(container.querySelector('.pipeline-tab__head h2')?.textContent).toBe(
      'Workflows',
    );
    expect(container.querySelector('[role=tablist]')).toBeNull();
  });

  it('shows no legacy view controls when Configuration is not offered', () => {
    const container = render('runs', false);
    expect(container.querySelector('[role="tablist"]')).toBeNull();
    expect(container.querySelector('.pipeline-tab__head')).toBeNull();
    expect(container.querySelector('button')).toBeNull();
    expect(shownView(container)).toBe('runs');
  });

  it('keeps a mobile pipeline on its runs, even from a #workflow link', () => {
    const container = render('configuration', true, 'expo-service-pipeline');
    expect(container.querySelector('button')).toBeNull();
    expect(shownView(container)).toBe('runs');
  });
});
