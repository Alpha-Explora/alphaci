import {
  assigneeChoices,
  boardErrorMessage,
  boardLoadMessage,
  canDrop,
  cardDue,
  cardNote,
  columnChoices,
  filterCards,
  landingIndex,
  NO_BOARD_FILTERS,
  personInitials,
  personLabel,
  splitTitle,
  versionTitle,
  withCard,
} from '@/features/checklists/model/board-rules';
import { notificationHref } from '@/features/notifications/model/notification-links';

import { ANA, boardCard, MIGUEL, projectBoard } from '../board/board-fixtures';

const board = projectBoard();
const ids = (cards: ReadonlyArray<{ id: string }>) => cards.map(({ id }) => id);

describe('board filters', () => {
  it('finds stories by title or Feature, by person and by Feature', () => {
    const find = (filters: Partial<typeof NO_BOARD_FILTERS>) =>
      ids(filterCards(board, { ...NO_BOARD_FILTERS, ...filters }));
    expect(find({})).toEqual(['story-1', 'story-2']);
    expect(find({ search: ' SAVED ' })).toEqual(['story-1']);
    expect(find({ search: 'orders' })).toEqual(['story-2']);
    expect(find({ mine: true })).toEqual(['story-2']);
    expect(find({ featureId: 'feature-1' })).toEqual(['story-1']);
    expect(find({ featureId: 'feature-1', mine: true })).toEqual([]);
  });
});

describe('moving a card', () => {
  const [todo, , inQa, done] = board.columns;

  it('is offered only where the server allows it', () => {
    const card = boardCard();
    expect(canDrop(card, inQa)).toBe(true);
    expect(canDrop(card, todo)).toBe(false);
    expect(canDrop(card, done)).toBe(false);
    expect(canDrop(null, inQa)).toBe(false);
  });

  it('lists the current column with the ones it can move to', () => {
    expect(ids(columnChoices(boardCard(), board.columns))).toEqual([
      'todo',
      'in_progress',
      'in_qa',
    ]);
    expect(ids(columnChoices(board.cards[1], board.columns))).toEqual(['done']);
  });

  it('changes one card and leaves the rest', () => {
    const next = withCard(board, 'story-1', { columnId: 'in_qa' });
    expect(next.cards.map(({ columnId }) => columnId)).toEqual([
      'in_qa',
      'done',
    ]);
    expect(board.cards[0].columnId).toBe('todo');
  });
});

describe('what a card shows', () => {
  it('lands a moved story in the order of the board', () => {
    const order = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(landingIndex([{ id: 'a' }, { id: 'c' }], order, 'b')).toBe(1);
    expect(landingIndex([{ id: 'a' }], order, 'c')).toBe(1);
    expect(landingIndex([], order, 'a')).toBe(0);
  });

  it('shows a due date until the story is Done', () => {
    const late = cardDue({ dueDate: '2026-12-20' }, 'in_qa', '2026-12-24');
    expect(late?.late).toBe(true);
    expect(cardDue({ dueDate: '2026-12-30' }, 'todo', '2026-12-24')?.late).toBe(
      false,
    );
    expect(cardDue({ dueDate: '2026-12-20' }, 'done', '2026-12-24')).toBeNull();
    expect(cardDue({ dueDate: null }, 'todo', '2026-12-24')).toBeNull();
  });

  it('writes one line of details, with trouble apart', () => {
    const today = '2026-12-24';
    const failed = {
      dueDate: '2026-12-22',
      priority: null,
      qaResult: 'failed',
    } as const;
    expect(cardNote(failed, 'in_progress', today)).toEqual({
      plain: [],
      alert: { failed: true, texts: ['QA failed', '2 days late'] },
    });
    expect(
      cardNote(
        { dueDate: '2026-12-25', priority: 'high', qaResult: null },
        'todo',
        today,
      ).plain,
    ).toEqual(['High', 'Due tomorrow']);
    expect(
      cardNote(
        { dueDate: null, priority: null, qaResult: 'accepted' },
        'done',
        today,
      ).plain,
    ).toEqual(['Accepted']);
  });

  it('sets the usual opening of a story apart and leaves other titles whole', () => {
    expect(splitTitle('As a shopper, I can pay by card')).toEqual({
      lead: 'As a shopper, I can ',
      rest: 'pay by card',
    });
    expect(splitTitle('As an admin, I want to see refunds').rest).toBe(
      'see refunds',
    );
    expect(splitTitle('Refund an order')).toEqual({
      lead: '',
      rest: 'Refund an order',
    });
  });

  it('names people and versions', () => {
    expect(personInitials(MIGUEL)).toBe('MD');
    expect(personInitials({ id: 'x', login: 'lloydlim1' })).toBe('LL');
    expect(personInitials({ id: 'x', login: null })).toBe('SO');
    expect(
      personInitials({ id: 'x', login: 'lloydlim1', name: 'Lloyd Abe Lim' }),
    ).toBe('LA');
  });

  it('shows the name, and the username only when two people share it', () => {
    const lloyd = { id: 'a', login: 'lloydlim1', name: 'Lloyd' };
    const other = { id: 'b', login: 'lloyd-dev', name: 'Lloyd' };
    const plain = { id: 'c', login: 'ana-qa' };
    expect(personLabel(plain, [lloyd, plain])).toBe('ana-qa');
    expect(personLabel(lloyd, [lloyd, plain])).toBe('Lloyd');
    expect(personLabel(lloyd, [lloyd, other])).toBe('Lloyd (@lloydlim1)');
    expect(versionTitle('v2')).toBe('Version 2');
    expect(versionTitle('2.1')).toBe('Version 2.1');
  });

  it('keeps an assignee who has left the team in the list', () => {
    const gone = { id: 'gone', login: 'gone' };
    expect(assigneeChoices([MIGUEL, ANA], gone)).toEqual([MIGUEL, ANA, gone]);
    expect(assigneeChoices([MIGUEL, ANA], ANA)).toEqual([MIGUEL, ANA]);
  });
});

describe('board messages', () => {
  const failure = (status: number, code?: string) =>
    Object.assign(new Error('x'), { status, details: { code } });

  it('explains a refused write in plain words', () => {
    expect(boardErrorMessage(failure(409, 'REQUIREMENT_ITEM_STALE'))).toMatch(
      /changed this story meanwhile/,
    );
    expect(boardErrorMessage(failure(401))).toMatch(/Sign in again/);
    expect(boardErrorMessage(failure(500))).toMatch(/could not be saved/);
    expect(boardLoadMessage(failure(404))).toMatch(/could not be found/);
    expect(boardLoadMessage(failure(500))).toMatch(/could not be loaded/);
  });

  it('opens the board from an assignment', () => {
    expect(
      notificationHref(
        {
          eventCode: 'project.story.assigned',
          projectId: 'p-1',
          groupId: null,
          deliveryProjectId: null,
        },
        'member',
      ),
    ).toBe('/projects/p-1#board');
  });
});
