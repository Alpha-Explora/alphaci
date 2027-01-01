import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { ProjectBoardPanel, ProjectStories } from '@/features/checklists/board';
import { boardRepository } from '@/features/checklists/data/board-repository';
import { projectQaRunsRepository } from '@/features/checklists/data/project-qa-runs-repository';
import { qaHistoryRepository } from '@/features/checklists/data/qa-history-repository';
import { requirementsRepository } from '@/features/checklists/data/requirements-repository';
import { storyCommentsRepository } from '@/features/checklists/data/story-comments-repository';
import { storyImagesRepository } from '@/features/checklists/data/story-images-repository';
import type { StoryImage } from '@/features/checklists/model/story-image-rules';
import type { ProjectBoard } from '@/features/checklists/model/board-rules';
import type { RequirementItem } from '@/features/checklists/model/requirement-types';

import { ANA, boardCard, projectBoard, requirementFor } from './board-fixtures';

jest.mock('@/features/checklists/data/board-repository', () => ({
  boardRepository: {
    get: jest.fn(),
    saveColumns: jest.fn(),
  },
}));
jest.mock('@/features/checklists/data/requirements-repository', () => ({
  requirementsRepository: {
    addItem: jest.fn(),
    archive: jest.fn(),
    deleteItem: jest.fn(),
    listForProject: jest.fn(),
    updateItem: jest.fn(),
  },
}));
jest.mock('@/features/checklists/data/iterations-repository', () => ({
  iterationsRepository: { current: () => new Promise(() => undefined) },
}));
jest.mock('@/features/checklists/data/qa-history-repository', () => ({
  qaHistoryRepository: { list: jest.fn() },
}));
jest.mock('@/features/checklists/data/project-qa-runs-repository', () => ({
  projectQaRunsRepository: { current: jest.fn() },
}));

jest.mock('@/features/checklists/data/story-images-repository', () => ({
  storyImagesRepository: { list: jest.fn(), add: jest.fn(), remove: jest.fn() },
}));
jest.mock('@/features/checklists/data/story-comments-repository', () => ({
  storyCommentsRepository: {
    list: jest.fn(),
    add: jest.fn(),
    remove: jest.fn(),
  },
}));
jest.mock('@/features/checklists/data/evidence-capture-repository', () => ({
  imageFromFile: async (file: File) => ({
    blob: file,
    type: 'image/webp',
    width: 4,
    height: 3,
  }),
}));

const repo = boardRepository as jest.Mocked<typeof boardRepository>;
const history = qaHistoryRepository as jest.Mocked<typeof qaHistoryRepository>;
const runs = projectQaRunsRepository as jest.Mocked<
  typeof projectQaRunsRepository
>;
const requirements = requirementsRepository as jest.Mocked<
  typeof requirementsRepository
>;
const comments = storyCommentsRepository as jest.Mocked<
  typeof storyCommentsRepository
>;
const images = storyImagesRepository as jest.Mocked<
  typeof storyImagesRepository
>;
const storyPicture = (id: string): StoryImage => ({
  id,
  contentType: 'image/webp',
  byteSize: 10,
  width: 4,
  height: 3,
  createdByLogin: 'lead',
  createdAt: '2027-01-02T00:00:00.000Z',
  url: `https://files.test/${id}`,
  urlExpiresAt: '2999-01-01T00:00:00.000Z',
  caption: null,
});

async function choosePictures(count: number) {
  const input = document.querySelector<HTMLInputElement>(
    'input[aria-label="Add images"]',
  )!;
  const files = Array.from(
    { length: count },
    (_, index) =>
      new File(['x'], `${String(index)}.png`, { type: 'image/png' }),
  );
  Object.defineProperty(input, 'files', { configurable: true, value: files });
  await settle(() =>
    input.dispatchEvent(new Event('change', { bubbles: true })),
  );
  await settle();
}

const MANAGER = { canManage: true, canAssign: true };
const CHECKOUT = {
  ...requirementFor('feature-1', 'Checkout', ['story-1']),
  description: 'Pay faster',
};

URL.createObjectURL = () => 'blob:picture';
URL.revokeObjectURL = () => undefined;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  jest.resetAllMocks();
  window.localStorage.clear();
  history.list.mockResolvedValue({ events: [], nextCursor: null });
  runs.current.mockResolvedValue({
    run: null,
    heads: [],
    stale: false,
    requirementsChanged: false,
  });
  requirements.listForProject.mockResolvedValue({
    deliveryProject: { id: 'dp-1', name: 'Shop', groupId: 'g-1' },
    requirements: [CHECKOUT],
    permissions: { canManage: true, canSetProgress: true },
  });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function settle(action: () => void = () => undefined) {
  await act(async () => {
    action();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function mount(board: ProjectBoard = projectBoard()) {
  repo.get.mockResolvedValue(board);
  await settle(() =>
    root.render(<ProjectBoardPanel deliveryProjectId="dp-1" appRole="lead" />),
  );
}

function column(name: string): HTMLElement {
  const found = host.querySelector<HTMLElement>(
    `section[aria-label="${name}"]`,
  );
  if (!found) throw new Error(`No column ${name}`);
  return found;
}

function cardIn(name: string): HTMLElement | null {
  return column(name).querySelector<HTMLElement>('.board-card');
}

function cardRow(): HTMLButtonElement {
  return host.querySelector<HTMLButtonElement>('.board-row')!;
}

function button(label: string): HTMLButtonElement {
  const found = [...document.querySelectorAll('button')].find(
    (entry) =>
      entry.getAttribute('aria-label') === label ||
      entry.textContent?.trim() === label,
  );
  if (!found) throw new Error(`No button ${label}`);
  return found;
}

function field<T extends HTMLInputElement | HTMLSelectElement>(
  label: string,
): T {
  const scope = document.querySelector('.hier-dialog') ?? document;
  const named = scope.querySelector<T>(`[aria-label="${label}"]`);
  if (named) return named;
  const wrapper = [...scope.querySelectorAll('label')].find((entry) =>
    entry.textContent?.startsWith(label),
  );
  const control = wrapper?.querySelector<T>('input, select, textarea');
  if (!control) throw new Error(`No field ${label}`);
  return control;
}

async function fill(label: string, value: string) {
  const control = field(label);
  await settle(() => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(control) as object,
      'value',
    )?.set?.call(control, value);
    control.dispatchEvent(
      new Event(control.tagName === 'SELECT' ? 'change' : 'input', {
        bubbles: true,
      }),
    );
  });
}

function drag(target: Element, type: string): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, {
    dataTransfer: {
      effectAllowed: '',
      setData: jest.fn(),
      setDragImage: jest.fn(),
    },
  });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

const stale = Object.assign(new Error('stale'), {
  status: 409,
  details: { code: 'REQUIREMENT_ITEM_STALE' },
});

describe('reading the board', () => {
  it('shows each story in its column', async () => {
    await mount();
    expect(host.textContent).toContain('Version 1');
    expect(cardIn('To do')?.textContent).toContain('Pay with a saved card');
    expect(cardIn('Done')?.textContent).toContain('Track an order');
    expect(host.textContent).toContain('1 of 2 done');
    expect(cardIn('In QA')).toBeNull();
  });

  it('keeps the column and story buttons for a Product owner or an admin', async () => {
    await mount();
    await settle(() => button('View').click());
    expect(host.textContent).toContain('Group into rows by');
    expect(host.textContent).not.toContain('Edit columns');
    expect(host.textContent).not.toContain('Add story');
  });

  it('narrows to my stories and says when nothing matches', async () => {
    await mount();
    await settle(() => button('Filter').click());
    await settle(() => button('My stories').click());
    expect(button('Filter, 1 on')).toBeDefined();
    expect(cardIn('To do')).toBeNull();
    expect(cardIn('Done')).not.toBeNull();
    await fill('Search stories', 'saved');
    expect(host.textContent).toContain('No story matches these filters.');
  });

  it('starts with the first Feature, for the one who writes them', async () => {
    await mount(projectBoard({ cards: [], features: [] }));
    expect(host.textContent).toContain('Your Product owner writes them.');
    act(() => root.unmount());
    root = createRoot(host);
    await mount(
      projectBoard({ cards: [], features: [], permissions: MANAGER }),
    );
    expect(host.textContent).toContain('Start with a Feature');
    expect(host.querySelector('.board-columns')).toBeNull();
    await settle(() => button('New Feature').click());
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'New Feature',
    );
  });

  it('imports stories from the board and from an empty one', async () => {
    await mount(projectBoard({ permissions: MANAGER }));
    await settle(() => button('Import').click());
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'Import stories',
    );
    act(() => root.unmount());
    root = createRoot(host);
    await mount(
      projectBoard({ cards: [], features: [], permissions: MANAGER }),
    );
    await settle(() => button('Import stories').click());
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'Download the template',
    );
  });

  it('explains a load failure and tries again', async () => {
    repo.get.mockRejectedValueOnce(
      Object.assign(new Error('x'), { status: 500 }),
    );
    await settle(() =>
      root.render(
        <ProjectBoardPanel deliveryProjectId="dp-1" appRole="lead" />,
      ),
    );
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'The board did not load',
    );
    repo.get.mockResolvedValue(projectBoard());
    await settle(() => button('Try again').click());
    expect(cardIn('To do')).not.toBeNull();
  });
});

describe('moving a story', () => {
  it('lands at once and is saved with its row version', async () => {
    await mount();
    let answer: () => void = () => undefined;
    requirements.updateItem.mockReturnValue(
      new Promise((resolve) => {
        answer = () => resolve({} as RequirementItem);
      }),
    );
    drag(cardIn('To do')!, 'dragstart');
    expect(column('Done').dataset.closed).toBe('true');
    expect(drag(column('Done'), 'dragover').defaultPrevented).toBe(false);
    expect(drag(column('In QA'), 'dragover').defaultPrevented).toBe(true);
    await settle(() => drag(column('In QA'), 'drop'));
    expect(cardIn('In QA')?.dataset.busy).toBe('true');
    expect(requirements.updateItem).toHaveBeenCalledWith(
      'feature-1',
      'story-1',
      {
        columnId: 'in_qa',
        expectedRowVersion: 4,
      },
    );
    const saved = projectBoard();
    saved.cards[0].columnId = 'in_qa';
    repo.get.mockResolvedValue(saved);
    await settle(() => answer());
    expect(cardIn('In QA')?.dataset.busy).toBeUndefined();
  });

  it('goes back when someone else changed the story', async () => {
    await mount();
    requirements.updateItem.mockRejectedValue(stale);
    drag(cardIn('To do')!, 'dragstart');
    await settle(() => drag(column('In QA'), 'drop'));
    expect(cardIn('To do')).not.toBeNull();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'Someone changed this story meanwhile',
    );
    expect(repo.get).toHaveBeenCalledTimes(2);
  });

  it('lifts the card, shows where it lands, and puts it back when let go', async () => {
    await mount();
    drag(cardIn('To do')!, 'dragstart');
    expect(document.querySelector('.board-ghost')?.textContent).toContain(
      'Pay with a saved card',
    );
    expect(cardIn('To do')?.dataset.dragging).toBe('true');
    expect(host.querySelector('.board-slot')).toBeNull();
    drag(column('In QA'), 'dragover');
    expect(column('In QA').querySelector('.board-slot')).not.toBeNull();
    drag(cardIn('To do')!, 'dragend');
    expect(document.querySelector('.board-ghost')).toBeNull();
    expect(cardIn('To do')?.dataset.dragging).toBeUndefined();
    expect(requirements.updateItem).not.toHaveBeenCalled();

    drag(cardIn('To do')!, 'dragstart');
    expect(host.querySelector('.board-slot')).toBeNull();
  });

  it('waits for a write before it reads the board again', async () => {
    await mount();
    let answer: () => void = () => undefined;
    requirements.updateItem.mockReturnValue(
      new Promise((resolve) => {
        answer = () => resolve({} as RequirementItem);
      }),
    );
    drag(cardIn('To do')!, 'dragstart');
    await settle(() => drag(column('In QA'), 'drop'));
    await settle(() => window.dispatchEvent(new Event('focus')));
    expect(repo.get).toHaveBeenCalledTimes(1);
    const saved = projectBoard();
    saved.cards[0].columnId = 'in_qa';
    repo.get.mockResolvedValue(saved);
    await settle(() => answer());
    expect(repo.get).toHaveBeenCalledTimes(3);
    expect(cardIn('In QA')).not.toBeNull();
  });
});

describe('the story panel', () => {
  it('moves and assigns without dragging', async () => {
    await mount();
    await settle(() => cardIn('To do')!.click());
    const panel = document.querySelector('.story-panel');
    expect(panel?.textContent).toContain('Pay with a saved card');
    expect(
      [...field<HTMLSelectElement>('Status').options].map((o) => o.text),
    ).toEqual(['To do', 'In progress', 'In QA']);
    expect(() => field('Priority')).toThrow();
    expect(() => button('More for this story')).toThrow();
    expect(panel?.textContent).toContain('None written yet.');

    repo.get.mockResolvedValue(projectBoard());
    await fill('Assigned to', ANA.id);
    expect(requirements.updateItem).toHaveBeenCalledWith(
      'feature-1',
      'story-1',
      {
        assigneeId: ANA.id,
      },
    );
    await fill('Status', 'in_progress');
    expect(requirements.updateItem).toHaveBeenLastCalledWith(
      'feature-1',
      'story-1',
      {
        columnId: 'in_progress',
        expectedRowVersion: 4,
      },
    );
    await settle(() => button('Close').click());
    expect(document.querySelector('.story-panel')).toBeNull();
  });

  it('lets a Product owner set the priority', async () => {
    await mount(projectBoard({ permissions: MANAGER }));
    await settle(() => cardIn('To do')!.click());
    await fill('Priority', 'high');
    expect(requirements.updateItem).toHaveBeenCalledWith(
      'feature-1',
      'story-1',
      { priority: 'high' },
    );
  });

  it('shows a picked due date at once and saves it without leaving the field', async () => {
    await mount(projectBoard({ permissions: MANAGER }));
    await settle(() => cardIn('To do')!.click());
    act(() => field('Due date').focus());
    const pause = () =>
      act(() => new Promise<void>((resolve) => setTimeout(resolve, 900)));
    await fill('Due date', '0202-01-31');
    await pause();
    expect(requirements.updateItem).not.toHaveBeenCalled();
    await fill('Due date', '2099-01-31');
    expect(document.querySelector('.story-panel')?.textContent).toContain(
      '2099',
    );
    expect(requirements.updateItem).not.toHaveBeenCalled();
    await pause();
    expect(requirements.updateItem).toHaveBeenCalledTimes(1);
    expect(requirements.updateItem).toHaveBeenCalledWith(
      'feature-1',
      'story-1',
      { dueDate: '2099-01-31' },
    );
  });

  it('saves a typed due date when the panel closes', async () => {
    await mount(projectBoard({ permissions: MANAGER }));
    await settle(() => cardIn('To do')!.click());
    act(() => field('Due date').focus());
    await fill('Due date', '2027-01-31');
    expect(requirements.updateItem).not.toHaveBeenCalled();
    await settle(() => {
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    expect(requirements.updateItem).toHaveBeenCalledWith(
      'feature-1',
      'story-1',
      { dueDate: '2027-01-31' },
    );
    expect(document.querySelector('.story-panel')).toBeNull();
  });

  it('shows the QA result, the test cases and the activity', async () => {
    const board = projectBoard();
    board.cards[0] = boardCard({
      qaResult: 'failed',
      testCaseCount: 1,
      columnId: 'in_progress',
    });
    runs.current.mockResolvedValue({
      run: {
        items: [
          {
            sourceItemId: 'story-1',
            status: 'failed',
            notes: 'The card is not offered',
            testCategories: [
              {
                testCases: [
                  {
                    id: 'case-1',
                    title: 'Pays with a saved card',
                    expectedResult: 'The order is saved',
                    status: 'failed',
                  },
                ],
              },
            ],
          },
        ],
      },
      heads: [],
    } as unknown as Awaited<ReturnType<typeof runs.current>>);
    history.list.mockResolvedValue({
      events: [
        {
          id: 'event-1',
          createdAt: '2026-12-20T00:00:00Z',
          iterationId: 'iteration-1',
          iterationNumber: 1,
          runId: 'run-1',
          itemId: 'story-1',
          title: 'Pay with a saved card',
          requirementName: 'Checkout',
          actorLogin: 'ana-qa',
          type: 'status_changed',
          fromStatus: 'pending',
          toStatus: 'failed',
          payload: { notes: 'The card is not offered' },
        },
      ],
      nextCursor: null,
    });
    await mount(board);
    await settle(() => cardIn('In progress')!.click());
    const text = document.querySelector('.story-panel')?.textContent;
    expect(text).toContain('What QA found');
    expect(text).toContain('0 of 1 passed');
    expect(text).toContain('Expected: The order is saved');
    expect(text).toContain('ana-qa QA failed');
  });
});

describe('for a Product owner', () => {
  it('adds a column', async () => {
    await mount(projectBoard({ permissions: MANAGER }));
    repo.saveColumns.mockResolvedValue(projectBoard({ permissions: MANAGER }));
    await settle(() => button('View').click());
    await settle(() => button('Edit columns').click());
    await settle(() => button('Add a column to In progress').click());
    await settle(() => button('Save columns').click());
    expect(document.body.textContent).toContain('Give every column a name.');
    await fill('Name of new column', 'Code review');
    await settle(() => button('Save columns').click());
    expect(repo.saveColumns).toHaveBeenCalledWith(
      'dp-1',
      expect.objectContaining({
        columns: expect.arrayContaining([
          { stage: 'in_progress', name: 'Code review', color: 'neutral' },
        ]) as unknown,
      }),
    );
  });

  it('asks where the cards go when a column is deleted', async () => {
    const board = projectBoard({ permissions: MANAGER });
    board.columns.splice(1, 0, {
      id: 'ready',
      stage: 'todo',
      name: 'Ready',
      color: 'teal',
    });
    await mount(board);
    repo.saveColumns.mockResolvedValue(board);
    await settle(() => button('View').click());
    await settle(() => button('Edit columns').click());
    await settle(() => button('Delete To do').click());
    expect(document.body.textContent).toContain('Move 1 card from To do to');
    expect(button('Delete Ready').disabled).toBe(true);
    await settle(() => button('Save columns').click());
    expect(repo.saveColumns.mock.calls[0][1].moves).toEqual([
      { fromColumnId: 'todo', toColumnId: 'ready' },
    ]);
  });

  it('creates another Feature from the board once one exists', async () => {
    await mount(projectBoard({ cards: [], permissions: MANAGER }));
    expect(host.querySelector('.board-columns')).not.toBeNull();
    await settle(() => button('New Feature').click());
    expect(
      document.querySelector('[role="dialog"] h2, [role="dialog"] h3')
        ?.textContent,
    ).toBe('New Feature');
  });

  it('adds a story with its priority, person, due date and check', async () => {
    const board = projectBoard({ permissions: MANAGER });
    const [person] = board.people;
    await mount(board);
    await settle(() => button('Add story').click());
    await fill('Story', 'Refund an order');
    const add = document.querySelector<HTMLButtonElement>(
      '.hier-dialog [type="submit"]',
    )!;
    expect(add.disabled).toBe(true);
    await fill('Feature', board.features[0].id);
    expect(add.disabled).toBe(false);
    await fill('Priority', 'high');
    await fill('Assigned to', person.id);
    await fill('Due date', '2027-01-08');
    await fill('QA check', 'playwright');
    await fill('Test', 'refund.spec.ts');
    const form = document.querySelector<HTMLFormElement>('.hier-dialog form')!;
    await settle(() => form.requestSubmit());
    expect(requirements.addItem).toHaveBeenCalledWith(board.features[0].id, {
      title: 'Refund an order',
      priority: 'high',
      assigneeId: person.id,
      dueDate: '2027-01-08',
      verificationType: 'playwright',
      testIdentifier: 'refund.spec.ts',
    });
  });

  it('saves the images with the new story, and says when one was not saved', async () => {
    const board = projectBoard({ permissions: MANAGER });
    requirements.addItem.mockResolvedValue({ id: 'new' } as RequirementItem);
    images.add.mockRejectedValueOnce(new Error('offline'));
    images.add.mockResolvedValueOnce(storyPicture('saved'));
    await mount(board);
    await settle(() => button('Add story').click());
    await fill('Feature', 'feature-2');
    await fill('Story', 'Refund an order');
    await choosePictures(2);
    const form = document.querySelector<HTMLFormElement>('.hier-dialog form')!;
    await settle(() => form.requestSubmit());
    expect(images.add.mock.calls.map(([story]) => story)).toEqual([
      { requirementId: 'feature-2', itemId: 'new' },
      { requirementId: 'feature-2', itemId: 'new' },
    ]);
    expect(host.textContent).toContain(
      'The story was added, but one image could not be saved.',
    );
  });

  it('shows the images of a story, adds one and removes one', async () => {
    const board = projectBoard({ permissions: MANAGER });
    board.cards = [{ ...board.cards[0], imageCount: 1 }];
    images.list.mockResolvedValue([storyPicture('one')]);
    images.add.mockResolvedValue(storyPicture('two'));
    await mount(board);
    expect(host.querySelector('[aria-label="1 image"]')).not.toBeNull();
    await settle(() => host.querySelector<HTMLElement>('.board-card')!.click());
    await settle();
    await choosePictures(1);
    expect(document.querySelectorAll('.image-tile')).toHaveLength(2);
    const remove = document.querySelector<HTMLButtonElement>(
      '[aria-label="Remove image 1"]',
    )!;
    await settle(() => remove.click());
    expect(images.remove).not.toHaveBeenCalled();
    await settle(() => button('Remove').click());
    expect(images.remove).toHaveBeenCalledWith(
      {
        requirementId: board.cards[0].requirementId,
        itemId: board.cards[0].id,
      },
      'one',
    );
    expect(document.querySelectorAll('.image-tile')).toHaveLength(1);
  });

  it('keeps a comment that was not sent, and shows it once it is', async () => {
    const board = projectBoard({
      permissions: { canManage: false, canAssign: true },
    });
    await mount(board);
    await settle(() => host.querySelector<HTMLElement>('.board-card')!.click());
    expect(comments.list).not.toHaveBeenCalled();
    comments.add.mockRejectedValueOnce(new Error('offline'));
    await fill('Write a comment', ' Which card? ');
    await settle(() => button('Comment').click());
    const box = document.querySelector<HTMLTextAreaElement>(
      '.comment-box textarea',
    )!;
    expect(box.value).toBe(' Which card? ');
    expect(document.body.textContent).toContain(
      'The comment could not be saved.',
    );
    comments.add.mockResolvedValueOnce({
      id: 'comment-1',
      body: 'Which card?',
      createdByLogin: 'ana',
      createdAt: '2027-01-03T00:00:00.000Z',
      canDelete: false,
      images: [],
    });
    await settle(() => button('Comment').click());
    expect(comments.add).toHaveBeenLastCalledWith(
      {
        requirementId: board.cards[0].requirementId,
        itemId: board.cards[0].id,
      },
      'Which card?',
      [],
    );
    expect(box.value).toBe('');
    expect(document.querySelector('.story-comment')?.textContent).toContain(
      'Which card?',
    );
  });

  it('adds a story to a Feature', async () => {
    await mount(projectBoard({ permissions: MANAGER }));
    await settle(() => button('Add story').click());
    await fill('Story', ' Refund an order ');
    await fill('Feature', 'feature-2');
    const form = document.querySelector<HTMLFormElement>('.hier-dialog form')!;
    await settle(() => form.requestSubmit());
    expect(requirements.addItem).toHaveBeenCalledWith('feature-2', {
      title: 'Refund an order',
    });
  });

  it('locks a delivered version', async () => {
    const board = projectBoard({ permissions: MANAGER });
    board.iteration = { ...board.iteration, status: 'delivered' };
    await mount(board);
    expect(host.textContent).toContain('This version is delivered');
    expect(host.textContent).not.toContain('Add story');
  });
});

describe('the list', () => {
  const manager = () => projectBoard({ permissions: MANAGER });

  async function mountList(board = manager()) {
    await mount(board);
    await settle(() => button('List').click());
  }

  it('groups the stories by Feature and remembers the choice', async () => {
    await mountList();
    expect(window.localStorage.getItem('alphaci.board.view')).toBe('list');
    const group = column('Checkout');
    expect(group.textContent).toContain('0 of 1 done');
    expect(group.textContent).toContain('Pay faster');
    expect(group.querySelector('.board-row')?.textContent).toContain(
      'Pay with a saved card',
    );
    expect(host.querySelector('.board-columns')).toBeNull();
  });

  it('leaves writing to a Product owner or an admin', async () => {
    await mountList(projectBoard());
    expect(host.textContent).not.toContain('New Feature');
    expect(host.textContent).not.toContain('Add story');
    expect(host.textContent).not.toContain('Add a System requirement');
    await settle(() => cardRow().click());
    expect(document.querySelector('.story-panel')?.textContent).not.toContain(
      'Delete',
    );
  });

  it('adds a story straight to a Feature', async () => {
    await mountList();
    await settle(() => button('Add a story to Orders').click());
    expect(field('Feature').value).toBe('feature-2');
  });

  it('edits and archives a Feature from its menu', async () => {
    await mountList();
    await settle(() => button('More for Checkout').click());
    await settle(() => button('Archive').click());
    requirements.archive.mockResolvedValue({
      ...CHECKOUT,
      archivedAt: '2026-12-25T00:00:00.000Z',
    });
    const form = document.querySelector<HTMLFormElement>('.hier-dialog form')!;
    await settle(() => form.requestSubmit());
    expect(requirements.archive).toHaveBeenCalledWith('feature-1');
    expect(repo.get).toHaveBeenCalledTimes(2);
  });

  it('folds a Feature away', async () => {
    await mountList();
    await settle(() => button('Checkout').click());
    expect(column('Checkout').querySelector('.board-row')).toBeNull();
  });

  it('edits the title in place and keeps the panel open while typing', async () => {
    await mountList();
    await settle(() => cardRow().click());
    const panel = document.querySelector('.story-panel')!;
    await settle(() =>
      panel.querySelector<HTMLElement>('.story-panel__title button')!.click(),
    );
    act(() => {
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    expect(document.querySelector('.story-panel')).not.toBeNull();
    expect(panel.textContent).toContain('Test cases');
    await fill('Title', ' ');
    await settle(() => button('Save').click());
    expect(panel.textContent).toContain('Give the user story a title.');
    await fill('Title', 'Pay with any\nsaved card');
    requirements.updateItem.mockResolvedValue({
      ...CHECKOUT.items[0],
      title: 'Pay with any saved card',
    });
    await settle(() => button('Save').click());
    expect(requirements.updateItem).toHaveBeenCalledWith(
      'feature-1',
      'story-1',
      expect.objectContaining({ title: 'Pay with any saved card' }),
    );
    expect(repo.get).toHaveBeenCalledTimes(2);
    expect(panel.querySelector('form')).toBeNull();
  });

  it('leaves the criteria alone when editing is cancelled with Escape', async () => {
    await mountList();
    await settle(() => cardRow().click());
    await settle(() => button('Add acceptance criteria').click());
    await fill('Acceptance criteria', 'The order is saved');
    await settle(() => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(document.querySelector('.story-panel form')).toBeNull();
    expect(document.querySelector('.story-panel')).not.toBeNull();
    expect(requirements.updateItem).not.toHaveBeenCalled();
  });

  it('asks which test checks the story, and saves a manual check at once', async () => {
    await mountList();
    await settle(() => cardRow().click());
    await fill('QA check', 'playwright');
    expect(requirements.updateItem).not.toHaveBeenCalled();
    await fill('Test', 'pay.spec.ts');
    const automated = {
      ...CHECKOUT.items[0],
      verificationType: 'playwright' as const,
      testIdentifier: 'pay.spec.ts',
    };
    requirements.updateItem.mockResolvedValue(automated);
    await settle(() => button('Save').click());
    expect(requirements.updateItem).toHaveBeenLastCalledWith(
      'feature-1',
      'story-1',
      {
        expectedRowVersion: 4,
        verificationType: 'playwright',
        testIdentifier: 'pay.spec.ts',
      },
    );
    await fill('QA check', 'manual');
    expect(requirements.updateItem).toHaveBeenLastCalledWith(
      'feature-1',
      'story-1',
      {
        expectedRowVersion: 4,
        verificationType: 'manual',
        testIdentifier: null,
      },
    );
  });

  it('asks before it deletes a story, then closes the panel', async () => {
    await mountList();
    await settle(() => cardRow().click());
    await settle(() => button('More for this story').click());
    expect(button('Move up').disabled).toBe(true);
    await settle(() => button('Delete').click());
    expect(requirements.deleteItem).not.toHaveBeenCalled();
    await settle(() => button('Delete').click());
    expect(requirements.deleteItem).toHaveBeenCalledWith(
      'feature-1',
      'story-1',
    );
    expect(document.querySelector('.story-panel')).toBeNull();
  });
});

describe('where the board is placed', () => {
  const show = (node: React.ReactNode) => settle(() => root.render(node));

  it('links to the Board of a Project that has a page for it', async () => {
    await show(
      <ProjectStories
        boardHref="/projects/p-1#board"
        deliveryProjectId="dp-1"
        appRole="lead"
      />,
    );
    expect(host.querySelector('a')?.getAttribute('href')).toBe(
      '/projects/p-1#board',
    );
    expect(repo.get).not.toHaveBeenCalled();
  });

  it('opens New Feature once when asked, and reports the Feature count', async () => {
    const onFeatureCount = jest.fn();
    repo.get.mockResolvedValue(projectBoard({ permissions: MANAGER }));
    const asked = (
      <ProjectStories
        boardHref={null}
        deliveryProjectId="dp-1"
        appRole="lead"
        newFeatureRequest={1}
        onFeatureCount={onFeatureCount}
      />
    );
    await show(asked);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'New Feature',
    );
    expect(onFeatureCount).toHaveBeenCalledWith(1);
    await settle(() => button('Cancel').click());
    await show(asked);
    expect(document.querySelector('.rq-batch')).toBeNull();
  });

  it('never opens New Feature for someone who cannot write one', async () => {
    repo.get.mockResolvedValue(projectBoard());
    await show(
      <ProjectStories
        boardHref={null}
        deliveryProjectId="dp-1"
        appRole="member"
        newFeatureRequest={1}
      />,
    );
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('points a delivered version to Release', async () => {
    const board = projectBoard();
    board.iteration = { ...board.iteration, status: 'delivered' };
    repo.get.mockResolvedValue(board);
    const onOpenHistory = jest.fn();
    await show(
      <ProjectBoardPanel
        deliveryProjectId="dp-1"
        appRole="member"
        onOpenHistory={onOpenHistory}
      />,
    );
    await settle(() => button('View in Release').click());
    expect(onOpenHistory).toHaveBeenCalled();
  });
});

describe('the Filter menu', () => {
  it('keeps the Feature when the view changes, and closes on Escape', async () => {
    await mount();
    await settle(() => button('Filter').click());
    await settle(() => button('Orders').click());
    await settle(() => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }),
      );
    });
    expect(host.querySelector('.tool-menu__panel')).toBeNull();
    expect(document.activeElement).toBe(button('Filter, 1 on'));
    expect(cardIn('To do')).toBeNull();
    await settle(() => button('List').click());
    expect(host.querySelector('section[aria-label="Checkout"]')).toBeNull();
    expect(column('Orders')).toBeDefined();
  });
});

describe('rows and folded columns', () => {
  function cell(name: string): HTMLElement {
    const found = host.querySelector<HTMLElement>(
      `[role="group"][aria-label="${name}"]`,
    );
    if (!found) throw new Error(`No cell ${name}`);
    return found;
  }
  const people = () =>
    projectBoard({
      cards: [
        boardCard({ assignee: ANA }),
        boardCard({ id: 'story-3', title: 'Refund an order' }),
      ],
    });

  it('groups into rows and moves a story inside its own row only', async () => {
    await mount(people());
    await settle(() => button('View').click());
    await settle(() => button('Person').click());
    expect(cell('ana-qa, To do').textContent).toContain('saved card');
    expect(cell('Nobody yet, To do').textContent).toContain('Refund an order');

    drag(cell('ana-qa, To do').querySelector('.board-card')!, 'dragstart');
    expect(drag(cell('Nobody yet, In QA'), 'dragover').defaultPrevented).toBe(
      false,
    );
    await settle(() => drag(cell('Nobody yet, In QA'), 'drop'));
    expect(requirements.updateItem).not.toHaveBeenCalled();

    repo.get.mockResolvedValue(people());
    await settle(() => drag(cell('ana-qa, In QA'), 'drop'));
    expect(requirements.updateItem).toHaveBeenCalledWith(
      'feature-1',
      'story-1',
      {
        columnId: 'in_qa',
        expectedRowVersion: 4,
      },
    );
  });

  it('folds a row away', async () => {
    await mount(people());
    await settle(() => button('View').click());
    await settle(() => button('Person').click());
    const head = [...host.querySelectorAll('.board-lane__head')][0];
    await settle(() => (head as HTMLButtonElement).click());
    expect(host.querySelector('[aria-label="ana-qa, To do"]')).toBeNull();
  });

  it('folds a column to its count, remembers it, and still takes a story', async () => {
    await mount();
    await settle(() => button('Fold In QA').click());
    expect(button('Unfold In QA, 0 stories')).toBeDefined();
    expect(window.localStorage.getItem('alphaci.board.folded')).toBe(
      'dp-1:in_qa',
    );
    repo.get.mockResolvedValue(projectBoard());
    drag(cardIn('To do')!, 'dragstart');
    await settle(() => drag(column('In QA'), 'drop'));
    expect(requirements.updateItem).toHaveBeenCalled();
    await settle(() => button('Unfold In QA, 0 stories').click());
    expect(button('Fold In QA')).toBeDefined();
  });

  it('marks an urgent story, in words too when QA failed it', async () => {
    await mount(
      projectBoard({
        cards: [boardCard({ priority: 'urgent', qaResult: 'failed' })],
      }),
    );
    expect(cardIn('To do')?.textContent).toContain('Urgent: Pay with');
    expect(cardIn('To do')?.textContent).toContain('QA failed');
  });
});
