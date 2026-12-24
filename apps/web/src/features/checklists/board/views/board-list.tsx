'use client';

import { useRef, useState } from 'react';

import { useDismiss } from '@/shared/browser/use-dismiss';

import type { RequirementDialogViewModel } from '../../requirements';
import { doneLabel, type BoardGroup } from '../../model/board-list-rules';
import {
  isUrgent,
  type BoardCard,
  type BoardColumn,
  type ProjectBoard,
} from '../../model/board-rules';
import type { Requirement } from '../../model/requirement-types';
import { CardLabelPill, CardPerson, DueText, UrgentText } from './board-card';
import { DownIcon, MoreIcon, PlusIcon } from './board-icons';

function StoryRow({
  card,
  column,
  onOpen,
}: Readonly<{
  card: BoardCard;
  column: BoardColumn;
  onOpen: () => void;
}>) {
  return (
    <li>
      <button
        type="button"
        className="board-row"
        data-color={column.color}
        data-urgent={isUrgent(card, column.stage) || undefined}
        onClick={onOpen}
      >
        <span className="board-row__title">
          <UrgentText card={card} stage={column.stage} />
          {card.title}
        </span>
        <span className="board-row__column">
          <span className="board-dot" aria-hidden="true" />
          {column.name}
        </span>
        <span className="board-row__label">
          <CardLabelPill card={card} />
        </span>
        <span className="board-row__due">
          <DueText card={card} stage={column.stage} />
        </span>
        <span className="board-row__person">
          <CardPerson card={card} />
        </span>
      </button>
    </li>
  );
}

function GroupMenu({
  requirement,
  dialog,
}: Readonly<{
  requirement: Requirement;
  dialog: RequirementDialogViewModel;
}>) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  useDismiss(open, root, () => setOpen(false));
  function choose(action: (requirement: Requirement) => void) {
    setOpen(false);
    action(requirement);
  }
  return (
    <span className="board-menu" ref={root}>
      <button
        type="button"
        className="board-icon-button"
        aria-label={`More for ${requirement.name}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MoreIcon />
      </button>
      {open ? (
        <span className="board-menu__panel">
          <button type="button" onClick={() => choose(dialog.openEdit)}>
            Edit
          </button>
          <button
            type="button"
            data-danger="true"
            onClick={() => choose(dialog.openArchive)}
          >
            Archive
          </button>
        </span>
      ) : null}
    </span>
  );
}

function GroupSection({
  group,
  board,
  canEdit,
  dialog,
  onOpen,
  onAddStory,
}: Readonly<{
  group: BoardGroup;
  board: ProjectBoard;
  canEdit: boolean;
  dialog: RequirementDialogViewModel;
  onOpen: (cardId: string) => void;
  onAddStory: (featureId: string) => void;
}>) {
  const [open, setOpen] = useState(true);
  const { requirement } = group;
  return (
    <section className="board-group" aria-label={group.name}>
      <header className="board-group__head">
        <button
          type="button"
          className="board-group__toggle"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <DownIcon />
          <span>{group.name}</span>
        </button>
        {requirement?.kind === 'system' ? (
          <span className="board-group__kind">System requirement</span>
        ) : null}
        <span className="board-group__done">{doneLabel(group)}</span>
        {canEdit ? (
          <span className="board-group__actions">
            <button
              type="button"
              className="board-text-button"
              aria-label={`Add a story to ${group.name}`}
              onClick={() => onAddStory(group.id)}
            >
              <PlusIcon />
              Add story
            </button>
            {requirement ? (
              <GroupMenu requirement={requirement} dialog={dialog} />
            ) : null}
          </span>
        ) : null}
      </header>
      {open ? (
        <>
          {requirement?.description ? (
            <p className="board-group__text">{requirement.description}</p>
          ) : null}
          <ul className="board-group__rows">
            {group.cards.map((card) => (
              <StoryRow
                key={card.id}
                card={card}
                column={
                  board.columns.find(({ id }) => id === card.columnId) ??
                  board.columns[0]
                }
                onOpen={() => onOpen(card.id)}
              />
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

export function BoardList({
  groups,
  board,
  canEdit,
  dialog,
  onOpen,
  onAddStory,
}: Readonly<{
  groups: BoardGroup[];
  board: ProjectBoard;
  canEdit: boolean;
  dialog: RequirementDialogViewModel;
  onOpen: (cardId: string) => void;
  onAddStory: (featureId: string) => void;
}>) {
  return (
    <div className="board-list">
      {groups.map((group) => (
        <GroupSection
          key={group.id}
          group={group}
          board={board}
          canEdit={canEdit}
          dialog={dialog}
          onOpen={onOpen}
          onAddStory={onAddStory}
        />
      ))}
      {canEdit ? (
        <button
          type="button"
          className="board-text-button"
          onClick={() => dialog.openCreate('system')}
        >
          <PlusIcon />
          Add a System requirement
        </button>
      ) : null}
    </div>
  );
}
