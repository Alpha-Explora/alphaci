import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { projectQaRunsRepository } from '../../../../../src/features/checklists/data/project-qa-runs-repository';
import { requirementsRepository } from '../../../../../src/features/checklists/data/requirements-repository';
import {
  normalizeProjectMyItems,
  normalizeProjectRun,
  normalizeProjectRunCurrent,
} from '../../../../../src/features/checklists/model/project-run-rules';
import {
  normalizeProjectRequirements,
  normalizeRequirement,
  normalizeRequirementItem,
} from '../../../../../src/features/checklists/model/requirement-rules';
import {
  RequirementDialog,
  useProjectRequirementsViewModel,
  useRequirementDialogViewModel,
} from '../../../../../src/features/checklists/requirements';
import { useProjectRunViewModel } from '../../../../../src/features/checklists/studio/view-models/use-project-run-view-model';
import { ProjectRunPanel } from '../../../../../src/features/checklists/studio/views/project-run-panel';
import type { AppRole } from '../../../../../src/shared/api/contracts';
import {
  feedItemWire,
  headWire,
  itemWire,
  myItemsWire,
  projectRequirementsWire,
  currentRunWire,
  projectRunWire,
  requirementWire,
  runItemWire,
  SHA_BE,
  SHA_BE_NEW,
} from '../requirement-fixtures';

jest.mock(
  '../../../../../src/features/checklists/data/requirements-repository',
  () => ({
    requirementsRepository: {
      listForProject: jest.fn(),
      create: jest.fn(),
      createBatch: jest.fn(),
      update: jest.fn(),
      archive: jest.fn(),
      addItem: jest.fn(),
      updateItem: jest.fn(),
      deleteItem: jest.fn(),
      reorderItems: jest.fn(),
    },
  }),
);

jest.mock(
  '../../../../../src/features/checklists/data/project-qa-runs-repository',
  () => ({
    projectQaRunsRepository: {
      current: jest.fn(),
      start: jest.fn(),
      setVerification: jest.fn(),
      signoff: jest.fn(),
      reopen: jest.fn(),
      myItems: jest.fn(),
    },
  }),
);

const requirements = requirementsRepository as jest.Mocked<
  typeof requirementsRepository
>;
const runs = projectQaRunsRepository as jest.Mocked<
  typeof projectQaRunsRepository
>;

let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  jest.clearAllMocks();
});

async function render(node: React.ReactNode): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(node);
  });
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
  return container;
}

function buttonNamed(
  container: HTMLElement,
  name: string,
): HTMLButtonElement | undefined {
  return [...container.querySelectorAll('button')].find(
    (button) => button.textContent?.trim() === name,
  );
}

function permissionsFor(role: AppRole) {
  return {
    canManage: role === 'lead' || role === 'admin',
    canSetProgress: role === 'member' || role === 'lead' || role === 'admin',
    canManageTestCases: role === 'qa' || role === 'lead' || role === 'admin',
  };
}

function loadRequirements(role: AppRole) {
  const wire = projectRequirementsWire({ permissions: permissionsFor(role) });
  if (role === 'qa') {
    for (const requirement of wire.requirements)
      for (const item of requirement.items) item.canSetProgress = false;
  }
  requirements.listForProject.mockResolvedValue(
    normalizeProjectRequirements(wire),
  );
}

function DialogHarness() {
  const list = useProjectRequirementsViewModel({
    deliveryProjectId: 'dp-1',
    enabled: true,
    appRole: 'lead',
  });
  const dialog = useRequirementDialogViewModel({
    deliveryProjectId: 'dp-1',
    onSaved: list.applyRequirement,
  });
  return (
    <>
      <button type="button" onClick={() => dialog.openCreate('functional')}>
        New Feature
      </button>
      <button type="button" onClick={() => dialog.openCreate('system')}>
        New system requirement
      </button>
      {list.functional.map((requirement) => (
        <button
          key={requirement.id}
          type="button"
          data-feature={requirement.name}
          onClick={() => dialog.openEdit(requirement)}
        >
          Edit
        </button>
      ))}
      <RequirementDialog vm={dialog} people={[{ id: 'u-1', login: 'sam' }]} />
    </>
  );
}

describe('RequirementDialog', () => {
  it('opens the New Feature dialog with a list of user stories, one input each', async () => {
    loadRequirements('lead');
    const container = await render(<DialogHarness />);
    await act(async () => buttonNamed(container, 'New Feature')!.click());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(document.activeElement?.getAttribute('placeholder')).toBe(
      'Checkout with saved cards',
    );
    expect(dialog.textContent).toContain('User stories (optional)');
    expect(dialog.textContent).not.toContain('one per line');
    expect(dialog.textContent).toContain('Create feature');
    expect(
      dialog.querySelector("textarea[placeholder^='As a shopper']"),
    ).toBeNull();

    const rows = () =>
      Array.from(
        dialog.querySelectorAll<HTMLInputElement>('.rq-story-row input'),
      );
    expect(rows().map((input) => input.getAttribute('aria-label'))).toEqual([
      'User story 1',
    ]);

    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    await act(async () => {
      setter.call(rows()[0], 'Save a card');
      rows()[0].dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      rows()[0].dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(rows().map((input) => input.value)).toEqual(['Save a card', '']);
    expect(document.activeElement).toBe(rows()[1]);
    expect(requirements.create).not.toHaveBeenCalled();

    await act(async () => buttonNamed(dialog, 'Add user story')!.click());
    expect(rows()).toHaveLength(3);
    await act(async () =>
      dialog
        .querySelector<HTMLButtonElement>('[aria-label="Remove user story 3"]')!
        .click(),
    );
    expect(rows()).toHaveLength(2);
  });

  it('takes the priority on the row and the rest under it', async () => {
    loadRequirements('lead');
    const container = await render(<DialogHarness />);
    await act(async () => buttonNamed(container, 'New Feature')!.click());
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    const more = dialog.querySelector<HTMLButtonElement>(
      '[aria-label="More for user story 1"]',
    )!;
    const choose = async (select: HTMLSelectElement, value: string) =>
      act(async () => {
        select.value = value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
    await choose(
      dialog.querySelector('[aria-label="Priority of user story 1"]')!,
      'high',
    );
    expect(more.getAttribute('aria-expanded')).toBe('false');
    await act(async () => more.click());
    const details = dialog.querySelector<HTMLElement>(
      '[aria-label="Details of user story 1"]',
    )!;
    expect(details.textContent).toContain('Due date');
    expect(details.textContent).toContain('QA check');
    await choose(details.querySelector('select')!, 'u-1');
    await act(async () => more.click());
    expect(dialog.querySelector('.rq-story-row__note')?.textContent).toBe(
      '@sam',
    );
  });

  it('calls them items in the New system requirement dialog', async () => {
    loadRequirements('lead');
    const container = await render(<DialogHarness />);
    await act(async () =>
      buttonNamed(container, 'New system requirement')!.click(),
    );
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Items (optional)');
    expect(dialog.querySelector('[aria-label="Item 1"]')).not.toBeNull();
    expect(buttonNamed(dialog, 'Add item')).toBeDefined();
  });

  describe('New Feature: a side list of Features beside an editor', () => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;

    async function type(input: HTMLInputElement, value: string) {
      await act(async () => {
        setter.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }

    async function press(
      target: HTMLElement,
      key: string,
      init: KeyboardEventInit = {},
    ) {
      await act(async () => {
        target.dispatchEvent(
          new KeyboardEvent('keydown', {
            key,
            bubbles: true,
            cancelable: true,
            ...init,
          }),
        );
      });
    }

    async function openNewFeature(opener = 'New Feature') {
      loadRequirements('lead');
      const container = await render(<DialogHarness />);
      await act(async () => buttonNamed(container, opener)!.click());
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      return document.querySelector<HTMLElement>('[role="dialog"]')!;
    }

    const tabs = (dialog: HTMLElement) => [
      ...dialog.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ];
    const tabLabel = (tab: HTMLElement) =>
      tab.querySelector('.rq-rail__name')?.textContent;
    const selectedTab = (dialog: HTMLElement) =>
      dialog.querySelector<HTMLButtonElement>(
        '[role="tab"][aria-selected="true"]',
      )!;
    const entryOf = (tab: HTMLElement) =>
      tab.closest<HTMLElement>('.rq-rail__entry')!;
    const pane = (dialog: HTMLElement) =>
      dialog.querySelector<HTMLElement>('[role="tabpanel"]')!;
    const nameField = (dialog: HTMLElement) =>
      pane(dialog).querySelector<HTMLInputElement>(
        'input.hier-input:not(.rq-story-row__input)',
      )!;
    const storyRows = (dialog: HTMLElement) => [
      ...pane(dialog).querySelectorAll<HTMLInputElement>(
        '.rq-story-row__input',
      ),
    ];
    const position = (dialog: HTMLElement) =>
      pane(dialog).querySelector('.rq-pane__position')?.textContent;
    const addButton = (dialog: HTMLElement) =>
      dialog.querySelector<HTMLButtonElement>('button.rq-rail__add')!;
    const removeButton = (dialog: HTMLElement, label: string) =>
      dialog.querySelector<HTMLButtonElement>(
        `button[aria-label="Remove ${label}"]`,
      );
    const submit = (dialog: HTMLElement) =>
      dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!;

    async function addNamed(dialog: HTMLElement, name: string) {
      await act(async () => addButton(dialog).click());
      await type(nameField(dialog), name);
    }

    it("is one wide, labelled dialog: a vertical tablist of Features beside the open one's editor", async () => {
      const dialog = await openNewFeature();
      expect(dialog.classList.contains('hier-dialog--wide')).toBe(true);
      expect(dialog.getAttribute('aria-labelledby')).toBeTruthy();
      expect(
        document.getElementById(dialog.getAttribute('aria-describedby')!)
          ?.textContent,
      ).toMatch(/Add one or several/);
      expect(
        dialog.querySelector('.hier-dialog-body .rq-batch .rq-rail'),
      ).not.toBeNull();
      expect(
        dialog.querySelector(".hier-dialog-footer button[type='submit']")
          ?.textContent,
      ).toBe('Create feature');

      const tablist = dialog.querySelector<HTMLElement>('[role="tablist"]')!;
      expect(tablist.getAttribute('aria-orientation')).toBe('vertical');
      expect(tablist.getAttribute('aria-label')).toBe('Features');
      const [only] = tabs(dialog);
      expect(tabs(dialog)).toHaveLength(1);
      expect(only.getAttribute('aria-selected')).toBe('true');
      expect(only.tabIndex).toBe(0);
      expect(only.getAttribute('aria-controls')).toBe(pane(dialog).id);
      expect(pane(dialog).getAttribute('aria-labelledby')).toBe(only.id);
      expect(tabLabel(only)).toBe('Untitled feature');
      expect(
        only.querySelector('.rq-rail__name')?.getAttribute('data-untitled'),
      ).toBe('true');
      expect(position(dialog)).toBe('Feature 1 of 1');
      expect(document.activeElement).toBe(nameField(dialog));
      expect(dialog.querySelector('.rq-rail__close')).toBeNull();
      expect(addButton(dialog).textContent).toContain('Add feature');
      expect(addButton(dialog).closest('[role="tablist"]')).toBeNull();
    });

    it('labels the tab with the Name as it is typed and counts its stories', async () => {
      const dialog = await openNewFeature();
      await type(nameField(dialog), '  Checkout   with saved cards ');
      const tab = selectedTab(dialog);
      expect(tabLabel(tab)).toBe('Checkout with saved cards');
      expect(tab.getAttribute('title')).toBe('Checkout with saved cards');
      expect(
        tab.querySelector('.rq-rail__name')?.getAttribute('data-untitled'),
      ).toBeNull();
      expect(tab.querySelector('.rq-rail__count')).toBeNull();
      expect(tab.textContent).toContain('No stories');

      await type(storyRows(dialog)[0], 'As a shopper, I can save a card');
      await press(storyRows(dialog)[0], 'Enter');
      await type(storyRows(dialog)[1], 'As a shopper, I can pay with it');
      expect(tab.querySelector('.rq-rail__count')?.textContent).toBe('2');
      expect(tab.textContent).toContain('2 stories');

      await type(nameField(dialog), '   ');
      expect(tabLabel(tab)).toBe('Untitled feature');
    });

    it("adds from the list's button and on Ctrl+Enter (Cmd+Enter): the new Feature opens, Name focused", async () => {
      const dialog = await openNewFeature();
      await type(nameField(dialog), 'Wallet');
      await act(async () => addButton(dialog).click());
      expect(tabs(dialog)).toHaveLength(2);
      expect(selectedTab(dialog)).toBe(tabs(dialog)[1]);
      expect(tabs(dialog).map((tab) => tab.tabIndex)).toEqual([-1, 0]);
      expect(position(dialog)).toBe('Feature 2 of 2');
      expect(nameField(dialog).value).toBe('');
      expect(document.activeElement).toBe(nameField(dialog));

      await press(storyRows(dialog)[0], 'Enter');
      expect(storyRows(dialog)).toHaveLength(2);
      await press(storyRows(dialog)[1], 'Enter', { ctrlKey: true });
      expect(tabs(dialog)).toHaveLength(3);
      expect(selectedTab(dialog)).toBe(tabs(dialog)[2]);
      expect(storyRows(dialog)).toHaveLength(1);
      expect(document.activeElement).toBe(nameField(dialog));
      await press(nameField(dialog), 'Enter', { metaKey: true });
      expect(tabs(dialog)).toHaveLength(4);
      expect(document.activeElement).toBe(nameField(dialog));
      expect(submit(dialog).textContent).toBe('Create feature');
    });

    it('moves between Features with Arrow Up/Down, Home and End, with a roving tabindex', async () => {
      const dialog = await openNewFeature();
      await type(nameField(dialog), 'Wallet');
      await addNamed(dialog, 'Refunds');
      await addNamed(dialog, 'Loyalty');
      expect(tabs(dialog).map(tabLabel)).toEqual([
        'Wallet',
        'Refunds',
        'Loyalty',
      ]);

      await press(selectedTab(dialog), 'ArrowUp');
      expect(tabLabel(selectedTab(dialog))).toBe('Refunds');
      expect(document.activeElement).toBe(selectedTab(dialog));
      expect(nameField(dialog).value).toBe('Refunds');
      expect(position(dialog)).toBe('Feature 2 of 3');
      expect(tabs(dialog).map((tab) => tab.tabIndex)).toEqual([-1, 0, -1]);

      await press(selectedTab(dialog), 'ArrowDown');
      expect(tabLabel(selectedTab(dialog))).toBe('Loyalty');
      await press(selectedTab(dialog), 'ArrowDown');
      expect(tabLabel(selectedTab(dialog))).toBe('Wallet');
      await press(selectedTab(dialog), 'End');
      expect(tabLabel(selectedTab(dialog))).toBe('Loyalty');
      await press(selectedTab(dialog), 'Home');
      expect(tabLabel(selectedTab(dialog))).toBe('Wallet');
      expect(document.activeElement).toBe(selectedTab(dialog));
      expect(pane(dialog).getAttribute('aria-labelledby')).toBe(
        selectedTab(dialog).id,
      );

      await act(async () => tabs(dialog)[1].click());
      expect(nameField(dialog).value).toBe('Refunds');
    });

    it('removes a Feature with its own close button and opens the neighbour', async () => {
      const dialog = await openNewFeature();
      await type(nameField(dialog), 'Wallet');
      await addNamed(dialog, 'Refunds');
      await addNamed(dialog, 'Loyalty');
      expect(submit(dialog).textContent).toBe('Create 3 features');
      await act(async () => tabs(dialog)[1].click());

      expect(removeButton(dialog, 'Refunds')!.tabIndex).toBe(0);
      expect(removeButton(dialog, 'Wallet')!.tabIndex).toBe(-1);
      expect(
        removeButton(dialog, 'Refunds')!.closest('[role="tab"]'),
      ).toBeNull();

      await act(async () => removeButton(dialog, 'Refunds')!.click());
      expect(tabs(dialog).map(tabLabel)).toEqual(['Wallet', 'Loyalty']);
      expect(tabLabel(selectedTab(dialog))).toBe('Loyalty');
      expect(document.activeElement).toBe(selectedTab(dialog));
      expect(position(dialog)).toBe('Feature 2 of 2');
      expect(submit(dialog).textContent).toBe('Create 2 features');

      await act(async () => removeButton(dialog, 'Loyalty')!.click());
      expect(tabs(dialog).map(tabLabel)).toEqual(['Wallet']);
      expect(nameField(dialog).value).toBe('Wallet');
      expect(dialog.querySelector('.rq-rail__close')).toBeNull();

      await act(async () => addButton(dialog).click());
      await act(async () => removeButton(dialog, 'Untitled feature')!.click());
      expect(tabs(dialog)).toHaveLength(1);
    });

    it('sends ONE batch request and adds every returned Feature to the list', async () => {
      requirements.createBatch.mockResolvedValue([
        normalizeRequirement(
          requirementWire({
            id: 'req-a',
            name: 'Wallet',
            items: [],
            createdAt: '2026-10-03T00:00:00Z',
          }),
        )!,
        normalizeRequirement(
          requirementWire({
            id: 'req-b',
            name: 'Refunds',
            items: [],
            createdAt: '2026-10-04T00:00:00Z',
          }),
        )!,
      ]);
      const dialog = await openNewFeature();
      await type(nameField(dialog), 'Wallet');
      await addNamed(dialog, 'Refunds');
      await act(async () => addButton(dialog).click());
      expect(submit(dialog).textContent).toBe('Create 2 features');
      await act(async () => submit(dialog).click());
      await act(async () => {
        await Promise.resolve();
      });
      expect(requirements.createBatch).toHaveBeenCalledTimes(1);
      expect(requirements.createBatch).toHaveBeenCalledWith('dp-1', {
        kind: 'functional',
        requirements: [{ name: 'Wallet' }, { name: 'Refunds' }],
      });
      expect(requirements.create).not.toHaveBeenCalled();
      const titles = [...document.querySelectorAll('[data-feature]')].map(
        (node) => node.getAttribute('data-feature'),
      );
      expect(titles).toEqual(expect.arrayContaining(['Wallet', 'Refunds']));
    });

    it("opens the Feature the server's error names, marks its tab and focuses its Name", async () => {
      requirements.createBatch.mockRejectedValue(
        Object.assign(new Error('HTTP 409'), {
          status: 409,
          details: { code: 'REQUIREMENT_NAME_TAKEN', index: 1 },
        }),
      );
      const dialog = await openNewFeature();
      await type(nameField(dialog), 'Wallet');
      await addNamed(dialog, 'Checkout with saved cards');
      await act(async () => tabs(dialog)[0].click());
      await act(async () => submit(dialog).click());
      await act(async () => {
        await Promise.resolve();
      });
      const second = tabs(dialog)[1];
      expect(selectedTab(dialog)).toBe(second);
      expect(entryOf(second).getAttribute('data-invalid')).toBe('true');
      expect(second.querySelector('.rq-rail__marker')?.textContent).toBe('!');
      expect(second.textContent).toContain('needs a fix');
      expect(entryOf(tabs(dialog)[0]).getAttribute('data-invalid')).toBeNull();
      expect(pane(dialog).textContent).toContain(
        'This Project already has a requirement with that name.',
      );
      expect(nameField(dialog).getAttribute('aria-invalid')).toBe('true');
      expect(
        document.getElementById(
          nameField(dialog).getAttribute('aria-describedby')!,
        )?.textContent,
      ).toMatch(/already has/);
      expect(dialog.querySelector('[role="alert"]')?.textContent).toBe(
        'Nothing was created. Fix "Checkout with saved cards", then try again.',
      );
      expect(document.activeElement).toBe(nameField(dialog));
    });

    it('validates before sending: opens the first Feature at fault and focuses the field at fault', async () => {
      const dialog = await openNewFeature();
      await act(async () => addButton(dialog).click());
      await type(storyRows(dialog)[0], 'Pay later');
      await addNamed(dialog, 'Gift cards');
      await type(storyRows(dialog)[0], 'Fine');
      await press(storyRows(dialog)[0], 'Enter');
      await type(storyRows(dialog)[1], 'y'.repeat(301));
      await act(async () => tabs(dialog)[0].click());

      await act(async () => submit(dialog).click());
      expect(requirements.createBatch).not.toHaveBeenCalled();
      expect(entryOf(tabs(dialog)[0]).getAttribute('data-invalid')).toBeNull();
      expect(entryOf(tabs(dialog)[1]).getAttribute('data-invalid')).toBe(
        'true',
      );
      expect(entryOf(tabs(dialog)[2]).getAttribute('data-invalid')).toBe(
        'true',
      );
      expect(selectedTab(dialog)).toBe(tabs(dialog)[1]);
      expect(pane(dialog).textContent).toContain('Give the Feature a name.');
      expect(document.activeElement).toBe(nameField(dialog));

      await type(nameField(dialog), 'Pay later');
      expect(entryOf(tabs(dialog)[1]).getAttribute('data-invalid')).toBeNull();
      await act(async () => submit(dialog).click());
      expect(selectedTab(dialog)).toBe(tabs(dialog)[2]);
      expect(pane(dialog).textContent).toContain(
        'Keep each user story under 300 characters.',
      );
      expect(document.activeElement).toBe(storyRows(dialog)[1]);
      expect(storyRows(dialog)[1].getAttribute('aria-invalid')).toBe('true');
      expect(nameField(dialog).getAttribute('aria-invalid')).toBeNull();
      expect(requirements.createBatch).not.toHaveBeenCalled();
    });

    it('words the System requirement dialog in its own terms', async () => {
      const dialog = await openNewFeature('New system requirement');
      expect(
        dialog.querySelector('[role="tablist"]')?.getAttribute('aria-label'),
      ).toBe('System requirements');
      expect(tabLabel(selectedTab(dialog))).toBe('Untitled requirement');
      expect(addButton(dialog).textContent).toContain('Add requirement');
      await type(nameField(dialog), 'Security');
      await act(async () => addButton(dialog).click());
      expect(removeButton(dialog, 'Untitled requirement')).not.toBeNull();
      await type(nameField(dialog), 'Performance');
      expect(position(dialog)).toBe('System requirement 2 of 2');
      expect(submit(dialog).textContent).toBe('Create 2 system requirements');
    });

    it('keeps the single form for an edit', async () => {
      loadRequirements('lead');
      const container = await render(<DialogHarness />);
      const edit =
        container.querySelector<HTMLButtonElement>(
          'button[aria-label^="Edit"]',
        ) ?? buttonNamed(container, 'Edit');
      await act(async () => edit!.click());
      const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
      expect(dialog.classList.contains('hier-dialog--wide')).toBe(false);
      expect(dialog.querySelector('[role="tablist"]')).toBeNull();
      expect(dialog.querySelector('.rq-rail')).toBeNull();
      expect(dialog.querySelector('button[type="submit"]')?.textContent).toBe(
        'Save',
      );
    });
  });
});

function RunHarness({ role }: Readonly<{ role: AppRole }>) {
  const vm = useProjectRunViewModel({
    deliveryProjectId: 'dp-1',
    enabled: true,
  });
  return <ProjectRunPanel deliveryProjectId="dp-1" vm={vm} appRole={role} />;
}

describe('ProjectRunPanel', () => {
  it('offers Passed only on the item a Developer marked Done', async () => {
    runs.current.mockResolvedValue(
      normalizeProjectRunCurrent(
        currentRunWire({ run: projectRunWire(), heads: [] }),
      ),
    );
    const container = await render(<RunHarness role="qa" />);
    const controls = [
      ...container.querySelectorAll<HTMLElement>('.pqa-verify'),
    ];
    expect(controls).toHaveLength(2);
    const offered = (group: HTMLElement) =>
      [...group.querySelectorAll<HTMLOptionElement>('option')]
        .filter((option) => !option.disabled)
        .map((option) => option.value);
    expect(offered(controls[0])).toContain('passed');
    expect(offered(controls[1])).not.toContain('passed');
    expect(offered(controls[1])).not.toContain('in_progress');
    expect(controls[0].querySelector('select')?.value).toBe('pending');
    expect(container.textContent).toContain(
      'A Developer marks this Done before QA can pass it.',
    );
    expect(container.textContent).toContain('Progress: Done');
    const groups = [...container.querySelectorAll('.pqa-group__title')].map(
      (title) => title.textContent,
    );
    expect(groups).toEqual([
      'FeatureCheckout with saved cards',
      'System requirementRelease smoke test',
    ]);
  });

  it('records Passed in one click, and opens the details for Failed', async () => {
    runs.current.mockResolvedValue(
      normalizeProjectRunCurrent(
        currentRunWire({ run: projectRunWire(), heads: [] }),
      ),
    );
    runs.setVerification.mockResolvedValue(
      normalizeProjectRun(projectRunWire()),
    );
    const container = await render(<RunHarness role="qa" />);
    const choose = async (control: HTMLElement, status: string) => {
      const select = control.querySelector<HTMLSelectElement>('select')!;
      await act(async () => {
        select.value = status;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
    };
    const first = container.querySelector<HTMLElement>('.pqa-verify')!;
    await choose(first, 'passed');
    expect(runs.setVerification).toHaveBeenCalledWith(
      'dp-1',
      'prun-1',
      'run-item-1',
      expect.objectContaining({ status: 'passed' }),
    );

    runs.setVerification.mockClear();
    const second = container.querySelectorAll<HTMLElement>('.pqa-verify')[1];
    await choose(second, 'failed');
    expect(runs.setVerification).not.toHaveBeenCalled();
    expect(
      container.querySelector('form.qa-item-editor')?.textContent,
    ).toContain('Severity');
    expect(
      container
        .querySelectorAll<HTMLElement>('.pqa-verify')[1]
        ?.querySelector('select')?.value,
    ).toBe('failed');
  });

  it('folds a fully passed requirement and filters to what is left to verify', async () => {
    runs.current.mockResolvedValue(
      normalizeProjectRunCurrent(
        currentRunWire({
          run: projectRunWire({
            items: [
              runItemWire({ status: 'passed' }),
              runItemWire({
                id: 'run-item-2',
                position: 1,
                title: 'Checkout works',
                requirementId: 'req-sys',
                requirementName: 'Release smoke test',
                requirementKind: 'system',
              }),
            ],
          }),
          heads: [],
        }),
      ),
    );
    const container = await render(<RunHarness role="qa" />);
    const toggles = [
      ...container.querySelectorAll<HTMLButtonElement>('.pqa-group__toggle'),
    ];
    expect(
      toggles.map((toggle) => toggle.getAttribute('aria-expanded')),
    ).toEqual(['false', 'true']);
    expect(container.querySelectorAll('.qa-run-item')).toHaveLength(1);
    expect(
      [...container.querySelectorAll('.pqa-group__progress')].map(
        (node) => node.textContent,
      ),
    ).toEqual(['1 of 1 passed', '0 of 1 passed']);
    await act(async () => toggles[0].click());
    const criteria = [
      ...container.querySelectorAll<HTMLDetailsElement>('details.pqa-criteria'),
    ];
    expect(criteria.map((node) => node.open)).toEqual([false, true]);

    const menu = container.querySelector<HTMLDetailsElement>(
      'details.filter-menu',
    )!;
    expect(menu.querySelector('summary')?.textContent).toBe('FilterAll2');
    const filters = [
      ...menu.querySelectorAll<HTMLButtonElement>('.filter-menu__option'),
    ];
    expect(filters.map((button) => button.textContent)).toEqual([
      'All2',
      'To verify1',
      'Passed1',
    ]);
    menu.open = true;
    await act(async () => filters[1].click());
    expect(filters[1].getAttribute('aria-pressed')).toBe('true');
    expect(menu.open).toBe(false);
    expect(menu.querySelector('summary')?.textContent).toBe('FilterTo verify1');
    expect(
      container.querySelector('.qa-summary .qa-run-card__started')?.textContent,
    ).toContain('2 items');
    expect(container.querySelectorAll('.qa-run-card__started')).toHaveLength(1);
    expect(
      [...container.querySelectorAll('.qa-run-item__title')].map(
        (node) => node.textContent,
      ),
    ).toEqual(['Checkout works']);
    expect(container.querySelector('.pqa-group__toggle')).toBeNull();
  });

  it('shows a Developer the run read-only', async () => {
    runs.current.mockResolvedValue(
      normalizeProjectRunCurrent(
        currentRunWire({
          run: projectRunWire({
            permissions: {
              canSetVerification: false,
              canSignOff: false,
              canReopen: false,
              canDispatch: false,
            },
          }),
        }),
      ),
    );
    const container = await render(<RunHarness role="member" />);
    expect(container.querySelector('.pqa-verify')).toBeNull();
    expect(buttonNamed(container, 'Sign off')).toBeUndefined();
  });

  it('names the repository that moved, and offers QA a run on the current heads', async () => {
    runs.current.mockResolvedValue(
      normalizeProjectRunCurrent(
        currentRunWire({
          run: projectRunWire({
            stale: true,
            repositories: [
              headWire(),
              headWire({
                projectId: 'proj-be',
                repoFullName: 'tone/orders-api',
                runSha: SHA_BE,
                currentSha: SHA_BE_NEW,
                moved: true,
              }),
            ],
          }),
        }),
      ),
    );
    const admin = await render(<RunHarness role="admin" />);
    expect(admin.textContent).toContain('This run is stale');
    expect(admin.textContent).toContain(
      'orders-api moved since this run (e4f5a6b → ffffeee)',
    );
    expect(
      buttonNamed(admin, 'Start a run on the current heads'),
    ).toBeDefined();
    act(() => root?.unmount());
    root = null;

    const qa = await render(<RunHarness role="qa" />);
    expect(qa.textContent).toContain('This run is stale');
    expect(qa.textContent).toContain(
      "The Project's code on uat changed since this run started.",
    );
    expect(qa.textContent).not.toContain('orders-api');
    expect(qa.textContent).not.toContain('storefront-web');
    expect(qa.querySelector('.pqa-heads')).toBeNull();
    expect(buttonNamed(qa, 'Start a run on the current heads')).toBeDefined();
  });

  it('says when requirements changed since sign-off', async () => {
    runs.current.mockResolvedValue(
      normalizeProjectRunCurrent(
        currentRunWire({
          run: projectRunWire({
            status: 'signed_off',
            requirementsChanged: true,
            items: [runItemWire({ status: 'passed' })],
            signoff: {
              id: 's1',
              verdict: 'APPROVED',
              summary: null,
              conditions: null,
              signedBy: { id: 'u', login: 'ana-qa' },
              signedAt: '2026-10-01T10:00:00Z',
            },
          }),
        }),
      ),
    );
    const container = await render(<RunHarness role="lead" />);
    expect(container.textContent).toContain(
      'Requirements changed since sign-off',
    );
    expect(container.textContent).toContain('Signed off');
  });

  it('lets QA start the first run and tells a Developer who can', async () => {
    runs.current.mockResolvedValue(
      normalizeProjectRunCurrent(
        currentRunWire({
          run: null,
          heads: [headWire({ runSha: null })],
        }),
      ),
    );
    runs.start.mockResolvedValue({
      created: true,
      run: normalizeProjectRunCurrent(currentRunWire({ run: projectRunWire() }))
        .run!,
    });
    const qa = await render(<RunHarness role="qa" />);
    expect(qa.textContent).not.toContain('storefront-web');
    expect(qa.textContent).toContain(
      'snapshots every requirement of this Project on its current uat build',
    );
    await act(async () => buttonNamed(qa, 'Start QA testing')!.click());
    expect(runs.start).toHaveBeenCalledWith('dp-1');
    act(() => root?.unmount());
    root = null;

    const dev = await render(<RunHarness role="member" />);
    expect(dev.textContent).toContain('storefront-web');
    expect(buttonNamed(dev, 'Start QA testing')).toBeUndefined();
    expect(dev.textContent).toContain(
      'QA Team members, Product owners and admins start QA testing.',
    );
  });
});
