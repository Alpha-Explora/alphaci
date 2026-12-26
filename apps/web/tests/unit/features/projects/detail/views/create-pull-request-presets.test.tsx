import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { CreatePullRequestView } from '../../../../../../src/features/projects/detail/views/workspace/create-pull-request-view';
import {
  compareProjectBranches,
  getProjectBranches,
} from '../../../../../../src/features/projects/detail/data/project-workspace-api';
import type { AppRole } from '../../../../../../src/shared/api/contracts';

jest.mock(
  '../../../../../../src/features/projects/detail/data/project-workspace-api',
  () => ({
    getProjectBranches: jest.fn(),
    compareProjectBranches: jest.fn(),
    createProjectPullRequest: jest.fn(),
  }),
);

const mockBranches = getProjectBranches as jest.MockedFunction<
  typeof getProjectBranches
>;
const mockCompare = compareProjectBranches as jest.MockedFunction<
  typeof compareProjectBranches
>;

describe('CreatePullRequestView presets', () => {
  let root: Root | null = null;
  let host: HTMLDivElement;

  beforeEach(() => {
    jest.resetAllMocks();
    host = document.createElement('div');
    document.body.appendChild(host);
    mockCompare.mockRejectedValue(new Error('not under test'));
  });

  afterEach(() => {
    act(() => root?.unmount());
    host.remove();
  });

  async function render(
    names: string[],
    appRole: AppRole,
    viewerLogin = 'lloyd',
  ) {
    mockBranches.mockResolvedValue({
      defaultBranch: 'main',
      canCreateBranch: true,
      branches: names.map((name) => ({
        name,
        protected: false,
        commitSha: 's',
      })),
    });
    await act(async () => {
      root = createRoot(host);
      root.render(
        <CreatePullRequestView
          projectId="p1"
          appRole={appRole}
          viewerLogin={viewerLogin}
          onCancel={() => undefined}
          onCreated={() => undefined}
          onViewExisting={() => undefined}
        />,
      );
    });
    await act(async () => {
      await Promise.resolve();
    });
  }

  function radios() {
    return [
      ...host.querySelectorAll<HTMLInputElement>(
        '[role="radiogroup"] input[type="radio"]',
      ),
    ];
  }

  function selects() {
    return [...host.querySelectorAll<HTMLSelectElement>('select.ws-select')];
  }

  function locked() {
    return [...host.querySelectorAll('.ws-compose__locked')].map(
      (branch) => branch.textContent,
    );
  }

  function trigger() {
    return host.querySelector<HTMLButtonElement>('.ws-compose__pick');
  }

  function options() {
    return [
      ...host.querySelectorAll<HTMLButtonElement>('.ws-branch-picker__option'),
    ];
  }

  function optionNames() {
    return options().map((option) => option.querySelector('code')?.textContent);
  }

  function search() {
    return host.querySelector<HTMLInputElement>('.ws-branch-picker__search');
  }

  function type(field: HTMLInputElement | null, value: string) {
    act(() => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set?.call(field, value);
      field?.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  function createButton() {
    return [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Create pull request',
    );
  }

  function comparison(head: string) {
    return {
      repoFullName: 'org/repo',
      base: 'dev',
      head,
      existingPullRequest: null,
      comparison: {
        status: 'ahead' as const,
        aheadBy: 1,
        behindBy: 0,
        totalCommits: 1,
        commits: [
          {
            sha: 'abc1234def',
            headline: 'Pay with a saved card',
            author: 'sam',
            authoredAt: null,
          },
        ],
        files: [],
        filesTruncated: false,
      },
    };
  }

  it('renders a labelled radiogroup with Feature to dev checked by default', async () => {
    await render(['dev', 'uat', 'feature/lloyd-a'], 'lead');

    const group = host.querySelector('[role="radiogroup"]');
    expect(group?.getAttribute('aria-label')).toBe('Pull request type');
    expect(radios().map((r) => r.parentElement?.textContent)).toEqual([
      'Feature to dev',
      'dev to uat',
      'Custom',
    ]);
    expect(radios().map((r) => r.checked)).toEqual([true, false, false]);
    expect(radios().every((r) => !r.disabled)).toBe(true);
  });

  it('locks the base and never offers main', async () => {
    await render(['main', 'dev', 'uat', 'feature/lloyd-a'], 'lead');

    expect(locked()).toEqual(['dev']);
    expect(selects()).toHaveLength(0);

    await act(async () => {
      radios()[2]?.click();
    });

    const [base] = selects();
    expect([...(base?.options ?? [])].map((o) => o.value)).not.toContain(
      'main',
    );
  });

  it('locks both branches on dev to uat', async () => {
    await render(['dev', 'uat', 'feature/lloyd-a'], 'lead');

    await act(async () => {
      radios()[1]?.click();
    });

    expect(locked()).toEqual(['dev', 'uat']);
    expect(trigger()).toBeNull();
  });

  it('frees both pickers on Custom', async () => {
    await render(['dev', 'uat', 'feature/lloyd-a'], 'lead');

    await act(async () => {
      radios()[2]?.click();
    });

    expect(radios().map((r) => r.checked)).toEqual([false, false, true]);
    expect(locked()).toEqual([]);
    expect(selects()).toHaveLength(1);
    expect(selects()[0]?.disabled).toBe(false);
    expect(trigger()?.disabled).toBe(false);
  });

  it('disables a preset whose branch is missing and says why in text', async () => {
    await render(['dev', 'feature/lloyd-a'], 'lead');

    const devToUat = radios()[1];
    expect(devToUat?.disabled).toBe(true);
    const reasonId = devToUat?.getAttribute('aria-describedby');
    expect(reasonId).toBeTruthy();
    expect(document.getElementById(reasonId ?? '')?.textContent).toContain(
      'uat',
    );
  });

  it('opens on the branch list, with the pipeline branches last', async () => {
    await render(['main', 'dev', 'uat', 'feature/sam-x', 'fix/y'], 'lead');

    expect(trigger()?.textContent).toContain('Choose your branch');
    expect(trigger()?.getAttribute('aria-expanded')).toBe('true');
    expect(optionNames()).toEqual(['feature/sam-x', 'fix/y', 'main', 'uat']);
    expect(createButton()?.disabled).toBe(true);
    expect(document.activeElement).not.toBe(search());
  });

  it('narrows the list as the person types, and says when nothing matches', async () => {
    await render(['dev', 'uat', 'feature/sam-x', 'fix/y'], 'lead');

    type(search(), 'SAM');
    expect(optionNames()).toEqual(['feature/sam-x']);

    type(search(), 'nothing here');
    expect(options()).toHaveLength(0);
    expect(host.textContent).toContain('No branch matches your search.');
  });

  it('choosing a branch closes the list and lets the pull request be created', async () => {
    await render(['dev', 'uat', 'feature/sam-x'], 'lead');
    mockCompare.mockResolvedValue(comparison('feature/sam-x'));

    await act(async () => {
      options()[0]?.click();
    });

    expect(search()).toBeNull();
    expect(trigger()?.textContent).toContain('feature/sam-x');
    expect(document.activeElement).toBe(trigger());
    expect(host.textContent).toContain('Ready to open');
    expect(createButton()?.disabled).toBe(false);
    expect(createButton()?.form).toBe(host.querySelector('form'));
  });

  it('reopens the list to change the branch, and Escape keeps the current one', async () => {
    mockCompare.mockResolvedValue(comparison('feature/lloyd-a'));
    await render(['dev', 'uat', 'feature/lloyd-a', 'fix/y'], 'lead');
    expect(options()).toHaveLength(0);

    act(() => trigger()?.click());
    expect(document.activeElement).toBe(search());
    expect(
      host
        .querySelector('.ws-branch-picker__option[aria-current="true"]')
        ?.querySelector('code')?.textContent,
    ).toBe('feature/lloyd-a');

    act(() => {
      search()?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });
    expect(options()).toHaveLength(0);
    expect(trigger()?.textContent).toContain('feature/lloyd-a');
  });

  it('says so when there is no branch to merge', async () => {
    await render(['dev'], 'lead');

    expect(host.textContent).toContain(
      'There is no other branch to merge into dev yet.',
    );
  });

  it('shows no preset group for QA', async () => {
    await render(['dev', 'uat'], 'qa');

    expect(host.querySelector('[role="radiogroup"]')).toBeNull();
    expect(host.textContent).toContain('QA does not open pull requests.');
    expect(createButton()).toBeUndefined();
  });
});
