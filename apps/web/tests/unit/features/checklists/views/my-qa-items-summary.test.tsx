import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { projectQaRunsRepository } from '../../../../../src/features/checklists/data/project-qa-runs-repository';
import type { QaScope } from '../../../../../src/features/checklists/model/qa-scope';
import { MyQaItemsSummary } from '../../../../../src/features/checklists/returned/views/my-qa-items-summary';
import { MyQaItemsCard } from '../../../../../src/features/checklists/returned/views/my-qa-items-card';

jest.mock(
  '../../../../../src/features/checklists/data/project-qa-runs-repository',
  () => ({
    projectQaRunsRepository: { myItems: jest.fn() },
  }),
);

const projectRuns = projectQaRunsRepository as jest.Mocked<
  typeof projectQaRunsRepository
>;

const PROJECT_SCOPE: QaScope = {
  kind: 'project',
  deliveryProjectId: 'dp-1',
  projectName: 'Checkout',
  projectHref: '/workflows?group=g-1&project=dp-1',
};

function feed(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    item: { id: `i-${index}` },
  }));
}

let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  jest.clearAllMocks();
});

async function poll(check: () => boolean, attempts = 50): Promise<void> {
  for (let i = 0; i < attempts; i += 1) {
    if (check()) return;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
  throw new Error('condition not met');
}

async function render(
  props: Partial<React.ComponentProps<typeof MyQaItemsSummary>> = {},
): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <MyQaItemsSummary
        enabled
        qaScope={PROJECT_SCOPE}
        onOpenChecklists={jest.fn()}
        {...props}
      />,
    );
  });
  return container;
}

function chips(container: HTMLElement): Record<string, string> {
  return Object.fromEntries(
    [...container.querySelectorAll('li.qa-summary__chip')].map((chip) => [
      chip.getAttribute('data-bucket'),
      chip.querySelector('.qa-summary__chip-count')?.textContent ?? '',
    ]),
  );
}

describe('MyQaItemsSummary', () => {
  it("counts a Project's buckets and links to the Project's My QA items", async () => {
    projectRuns.myItems.mockResolvedValue({
      returned: feed(2),
      inProgress: feed(0),
      todo: feed(3),
      readyForQa: feed(1),
    } as never);
    const container = await render({ qaScope: PROJECT_SCOPE });
    await poll(
      () =>
        container.querySelector("[data-testid='my-qa-items-summary']") !== null,
    );

    expect(projectRuns.myItems).toHaveBeenCalledWith('dp-1');
    expect(chips(container)).toEqual({
      returned: '2',
      inProgress: '0',
      todo: '3',
      readyForQa: '1',
    });
    const link = container.querySelector('a.qa-summary__open');
    expect(link?.textContent).toBe('Open progress');
    expect(link?.getAttribute('href')).toBe(
      '/workflows?group=g-1&project=dp-1#my-qa-items',
    );
  });

  it('draws nothing for a repository that is not in a Project', async () => {
    const container = await render({ qaScope: { kind: 'repository' } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(container.innerHTML).toBe('');
    expect(projectRuns.myItems).not.toHaveBeenCalled();
  });

  it('stays out of the way when there is nothing to count', async () => {
    projectRuns.myItems.mockResolvedValue({
      returned: [],
      inProgress: [],
      todo: [],
      readyForQa: [],
    } as never);
    const container = await render();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(container.innerHTML).toBe('');
  });

  it('reads nothing while disabled', async () => {
    const container = await render({ enabled: false });
    expect(container.innerHTML).toBe('');
    expect(projectRuns.myItems).not.toHaveBeenCalled();
  });

  it('scrolls to and focuses its heading for a ?focus=my-qa-items deep link', async () => {
    const scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    projectRuns.myItems.mockResolvedValue({
      returned: feed(1),
      inProgress: [],
      todo: [],
      readyForQa: [],
    } as never);
    const container = await render({ highlightRequested: true });
    await poll(() => scrollIntoView.mock.calls.length > 0);
    expect(document.activeElement?.id).toBe('qa-summary-title');
    expect(container.querySelector('.qa-mine--focused')).not.toBeNull();
  });

  it('offers a retry when the list cannot be read', async () => {
    projectRuns.myItems.mockRejectedValue(new Error('boom'));
    const container = await render();
    await poll(() => container.querySelector("[role='alert']") !== null);
    expect(
      [...container.querySelectorAll('button')].map((b) => b.textContent),
    ).toEqual(['Try again']);
  });
});

describe('MyQaItemsCard with the Project list elsewhere', () => {
  async function renderCard(): Promise<HTMLElement> {
    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <MyQaItemsCard
          enabled
          appRole="member"
          qaScope={PROJECT_SCOPE}
          projectListElsewhere
        />,
      );
    });
    return container;
  }

  it('draws nothing while the Project has its own list', async () => {
    const container = await renderCard();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(container.innerHTML).toBe('');
    expect(projectRuns.myItems).not.toHaveBeenCalled();
  });
});
