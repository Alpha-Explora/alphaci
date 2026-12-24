'use client';

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

import { useDismiss } from '@/shared/browser/use-dismiss';

import {
  BACKLOG_PRIORITIES,
  priorityLabel,
} from '../../model/backlog-schedule-rules';
import {
  assigneeChoices,
  cardLabel,
  columnChoices,
  personName,
  type BoardCard,
  type ProjectBoard,
} from '../../model/board-rules';
import type { BacklogPriority } from '../../model/requirement-types';
import type { ProjectBoardViewModel } from '../view-models/use-project-board-view-model';
import { CloseIcon } from './board-icons';

type PanelProps = Readonly<{
  vm: ProjectBoardViewModel;
  board: ProjectBoard;
  card: BoardCard;
}>;

function PlaceFields({ vm, board, card }: PanelProps) {
  const choices = columnChoices(card, board.columns);
  const busy = vm.busyIds.includes(card.id);
  return (
    <>
      <label className="hier-field">
        <span className="hier-field-label">Column</span>
        <select
          className="hier-select"
          value={card.columnId}
          disabled={busy || choices.length < 2}
          onChange={(event) => vm.move(card.id, event.target.value)}
        >
          {choices.map((column) => (
            <option key={column.id} value={column.id}>
              {column.name}
            </option>
          ))}
        </select>
      </label>
      <label className="hier-field">
        <span className="hier-field-label">Assigned to</span>
        <select
          className="hier-select"
          value={card.assignee?.id ?? ''}
          disabled={busy || !board.permissions.canAssign}
          onChange={(event) => vm.assign(card.id, event.target.value)}
        >
          <option value="">Nobody</option>
          {assigneeChoices(board.people, card.assignee).map((person) => (
            <option key={person.id} value={person.id}>
              {personName(person)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

function ScheduleFields({ vm, board, card }: PanelProps) {
  const locked =
    !board.permissions.canManage ||
    board.iteration.status !== 'active' ||
    vm.busyIds.includes(card.id);
  return (
    <>
      <label className="hier-field">
        <span className="hier-field-label">Priority</span>
        <select
          className="hier-select"
          value={card.priority ?? ''}
          disabled={locked}
          onChange={(event) =>
            vm.schedule(card.id, {
              priority: (event.target.value as BacklogPriority) || null,
            })
          }
        >
          <option value="">None</option>
          {BACKLOG_PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {priorityLabel(priority)}
            </option>
          ))}
        </select>
      </label>
      <label className="hier-field">
        <span className="hier-field-label">Due date</span>
        <input
          key={card.dueDate ?? ''}
          className="hier-input"
          type="date"
          defaultValue={card.dueDate ?? ''}
          disabled={locked}
          onBlur={(event) => {
            const dueDate = event.target.value || null;
            if (dueDate !== card.dueDate) vm.schedule(card.id, { dueDate });
          }}
        />
      </label>
    </>
  );
}

function testCaseText(count: number): string {
  if (count === 0) return 'No test cases yet.';
  return count === 1 ? '1 test case.' : `${String(count)} test cases.`;
}

export function StoryPanel({
  vm,
  board,
  card,
  onOpenChecklists,
}: PanelProps & Readonly<{ onOpenChecklists: () => void }>) {
  const root = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const label = cardLabel(card);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    close.current?.focus();
    return () => opener?.focus();
  }, []);
  useDismiss(true, root, () => vm.open(null));

  return createPortal(
    <aside
      className="story-panel"
      ref={root}
      role="dialog"
      aria-labelledby={titleId}
    >
      <header className="story-panel__head">
        <span className="board-card__feature">{card.featureName}</span>
        <button
          ref={close}
          type="button"
          className="board-icon-button"
          aria-label="Close"
          onClick={() => vm.open(null)}
        >
          <CloseIcon />
        </button>
      </header>
      <h2 className="story-panel__title" id={titleId}>
        {card.title}
      </h2>
      {label ? (
        <span className="board-label" data-tone={label.tone}>
          {label.text}
        </span>
      ) : null}
      {vm.error ? (
        <p className="board-error" role="alert">
          {vm.error}
        </p>
      ) : null}
      <div className="story-panel__fields">
        <PlaceFields vm={vm} board={board} card={card} />
        <ScheduleFields vm={vm} board={board} card={card} />
      </div>
      <h3 className="story-panel__label">Acceptance criteria</h3>
      <p className="story-panel__text">
        {card.acceptanceCriteria ?? 'None written yet.'}
      </p>
      <h3 className="story-panel__label">Testing</h3>
      <p className="story-panel__text">{testCaseText(card.testCaseCount)}</p>
      <button
        type="button"
        className="ghost-button story-panel__link"
        onClick={() => {
          vm.open(null);
          onOpenChecklists();
        }}
      >
        Open in Checklists
      </button>
    </aside>,
    document.body,
  );
}
