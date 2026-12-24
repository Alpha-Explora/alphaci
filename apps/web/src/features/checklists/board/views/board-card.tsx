'use client';

import { todayDateOnly } from '../../model/backlog-schedule-rules';
import {
  cardDue,
  cardLabel,
  isUrgent,
  personInitials,
  personName,
  type BoardCard,
  type BoardStage,
} from '../../model/board-rules';

export function CardLabelPill({ card }: Readonly<{ card: BoardCard }>) {
  const label = cardLabel(card);
  if (!label) return null;
  return (
    <span className="board-label" data-tone={label.tone}>
      {label.text}
    </span>
  );
}

export function UrgentText({
  card,
  stage,
}: Readonly<{ card: BoardCard; stage: BoardStage }>) {
  if (!isUrgent(card, stage) || !card.qaResult) return null;
  return <span className="sr-only">Urgent: </span>;
}

export function DueText({
  card,
  stage,
}: Readonly<{ card: BoardCard; stage: BoardStage }>) {
  const due = cardDue(card, stage, todayDateOnly());
  if (!due) return null;
  return (
    <span className="board-card__due" data-late={due.late}>
      {due.text}
    </span>
  );
}

export function CardPerson({ card }: Readonly<{ card: BoardCard }>) {
  if (!card.assignee) return null;
  const name = personName(card.assignee);
  return (
    <span
      className="board-person"
      title={name}
      aria-label={`Assigned to ${name}`}
      role="img"
    >
      {personInitials(card.assignee)}
    </span>
  );
}

function CardFoot({
  card,
  stage,
}: Readonly<{ card: BoardCard; stage: BoardStage }>) {
  const due = cardDue(card, stage, todayDateOnly());
  if (!cardLabel(card) && !due && !card.assignee) return null;
  return (
    <span className="board-card__foot">
      <CardLabelPill card={card} />
      <DueText card={card} stage={stage} />
      <CardPerson card={card} />
    </span>
  );
}

export function BoardCardItem({
  card,
  stage,
  busy,
  onOpen,
  onDragStart,
  onDragEnd,
}: Readonly<{
  card: BoardCard;
  stage: BoardStage;
  busy: boolean;
  onOpen: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}>) {
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- the title is a button for the keyboard, the whole card is a larger target for the pointer
    <li
      className="board-card"
      data-busy={busy || undefined}
      data-urgent={isUrgent(card, stage) || undefined}
      draggable={card.moveStages.length > 0 && !busy}
      onClick={onOpen}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', card.title);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
    >
      <span className="board-card__feature">{card.featureName}</span>
      <button type="button" className="board-card__title">
        <UrgentText card={card} stage={stage} />
        {card.title}
      </button>
      <CardFoot card={card} stage={stage} />
    </li>
  );
}
