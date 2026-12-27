'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import type { UpdateStoryRequest } from '@/shared/api/contracts';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

import { boardRepository } from '../../data/board-repository';
import { requirementsRepository } from '../../data/requirements-repository';
import { useIterationEpoch } from '../../iteration';
import type { SetScheduleInput } from '../../model/backlog-schedule-rules';
import {
  columnsRequest,
  type ColumnsDraft,
} from '../../model/board-column-rules';
import {
  boardErrorMessage,
  boardLoadMessage,
  canDrop,
  filterCards,
  NO_BOARD_FILTERS,
  withCard,
  type BoardCard,
  type BoardFilters,
  type ProjectBoard,
} from '../../model/board-rules';

export interface NewStory {
  featureId: string;
  title: string;
  acceptanceCriteria: string;
}

export interface ProjectBoardViewModel {
  status: 'loading' | 'ready' | 'error';
  loadError: string | null;
  board: ProjectBoard | null;
  cards: BoardCard[];
  filters: BoardFilters;
  setFilters: (patch: Partial<BoardFilters>) => void;
  error: string | null;
  dismissError: () => void;
  busyIds: readonly string[];
  openCard: BoardCard | null;
  open: (cardId: string | null) => void;
  move: (cardId: string, columnId: string) => void;
  assign: (cardId: string, assigneeId: string) => void;
  schedule: (cardId: string, input: SetScheduleInput) => void;
  addStory: (story: NewStory) => Promise<string | null>;
  saveColumns: (draft: ColumnsDraft) => Promise<string | null>;
  reload: () => void;
}

export function useProjectBoardViewModel(
  deliveryProjectId: string,
): ProjectBoardViewModel {
  const [board, setBoard] = useState<ProjectBoard | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilterState] = useState(NO_BOARD_FILTERS);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<readonly string[]>([]);
  const [nonce, setNonce] = useState(0);
  const requests = useLatestRequestSequence();
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const epoch = useIterationEpoch(deliveryProjectId);

  const reload = useCallback(() => setNonce((value) => value + 1), []);

  useEffect(() => {
    const lease = requests.begin();
    queue.current
      .then(() => boardRepository.get(deliveryProjectId))
      .then((next) => {
        if (!lease.isCurrent()) return;
        setBoard(next);
        setLoadError(null);
      })
      .catch((cause: unknown) => {
        if (lease.isCurrent()) setLoadError(boardLoadMessage(cause));
      });
  }, [deliveryProjectId, epoch, nonce, requests]);

  useEffect(() => {
    window.addEventListener('focus', reload);
    return () => window.removeEventListener('focus', reload);
  }, [reload]);

  async function send(
    action: () => Promise<ProjectBoard>,
    optimistic?: ProjectBoard,
  ): Promise<string | null> {
    const lease = requests.begin();
    const before = board;
    if (optimistic) setBoard(optimistic);
    const turn = queue.current.then(action);
    queue.current = turn.catch(() => undefined);
    try {
      const next = await turn;
      if (lease.isCurrent()) setBoard(next);
      return null;
    } catch (cause) {
      if (lease.isCurrent()) setBoard(before);
      reload();
      return boardErrorMessage(cause);
    }
  }

  async function changeStory(
    card: BoardCard,
    shown: Partial<BoardCard>,
    change: UpdateStoryRequest,
  ) {
    const cardId = card.id;
    if (!board || busyIds.includes(cardId)) return;
    setBusyIds((ids) => [...ids, cardId]);
    setError(null);
    const problem = await send(
      async () => {
        await requirementsRepository.updateItem(
          card.requirementId,
          cardId,
          change,
        );
        return boardRepository.get(deliveryProjectId);
      },
      withCard(board, cardId, shown),
    );
    setBusyIds((ids) => ids.filter((id) => id !== cardId));
    if (problem) setError(problem);
  }

  function findCard(cardId: string): BoardCard | null {
    return board?.cards.find(({ id }) => id === cardId) ?? null;
  }

  function move(cardId: string, columnId: string) {
    const card = findCard(cardId);
    const column = board?.columns.find(({ id }) => id === columnId);
    if (!card || !column || !canDrop(card, column)) return;
    void changeStory(
      card,
      { columnId },
      { columnId, expectedRowVersion: card.rowVersion },
    );
  }

  function assign(cardId: string, assigneeId: string) {
    const card = findCard(cardId);
    if (!card) return;
    const assignee = board?.people.find(({ id }) => id === assigneeId) ?? null;
    void changeStory(card, { assignee }, { assigneeId: assigneeId || null });
  }

  function schedule(cardId: string, input: SetScheduleInput) {
    const card = findCard(cardId);
    if (card) void changeStory(card, input, input);
  }

  return {
    status: statusOf(board, loadError),
    loadError,
    board,
    cards: board ? filterCards(board, filters) : [],
    filters,
    setFilters: (patch) =>
      setFilterState((current) => ({ ...current, ...patch })),
    error,
    dismissError: () => setError(null),
    busyIds,
    openCard: openId ? findCard(openId) : null,
    open: setOpenId,
    move,
    assign,
    schedule,
    addStory: ({ featureId, title, acceptanceCriteria }) =>
      send(async () => {
        await requirementsRepository.addItem(featureId, {
          title: title.trim(),
          acceptanceCriteria: acceptanceCriteria.trim() || null,
        });
        return boardRepository.get(deliveryProjectId);
      }),
    saveColumns: (draft) =>
      send(() =>
        boardRepository.saveColumns(deliveryProjectId, columnsRequest(draft)),
      ),
    reload,
  };
}

function statusOf(
  board: ProjectBoard | null,
  loadError: string | null,
): ProjectBoardViewModel['status'] {
  if (board) return 'ready';
  return loadError ? 'error' : 'loading';
}
