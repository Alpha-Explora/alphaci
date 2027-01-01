'use client';

import type { DragEvent, ReactNode } from 'react';

import { todayDateOnly } from '../../model/backlog-schedule-rules';
import {
  cardNote,
  isUrgent,
  personInitials,
  personName,
  splitTitle,
  type BoardCard,
  type BoardStage,
} from '../../model/board-rules';
import { CommentIcon, ImageIcon, UrgentIcon } from './board-icons';

type Shown = Readonly<{ card: BoardCard; stage: BoardStage }>;

export function CardTitle({ card, stage }: Shown) {
  const { lead, rest } = splitTitle(card.title);
  return (
    <>
      {isUrgent(card, stage) ? (
        <span className="board-title__urgent" title="Urgent">
          <UrgentIcon />
          <span className="sr-only">Urgent: </span>
        </span>
      ) : null}
      {lead ? <span className="sr-only">{lead}</span> : null}
      <span className="board-title__text" title={card.title}>
        {rest}
      </span>
    </>
  );
}

export function CardNote({
  card,
  stage,
  feature,
}: Shown & Readonly<{ feature: boolean }>) {
  const { alert, plain } = cardNote(card, stage, todayDateOnly());
  const texts = feature && !alert.failed ? [card.featureName, ...plain] : plain;
  if (texts.length + alert.texts.length === 0) return null;
  return (
    <span className="board-note-line">
      {texts.map((text) => (
        <span key={text} title={text}>
          {text}
        </span>
      ))}
      {alert.texts.map((text) => (
        <span key={text} data-alert="true">
          {text}
        </span>
      ))}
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

function CardCount({
  count,
  one,
  children,
}: Readonly<{ count: number; one: string; children: ReactNode }>) {
  if (count === 0) return null;
  const label = `${String(count)} ${count === 1 ? one : `${one}s`}`;
  return (
    <span className="board-count" title={label} aria-label={label} role="img">
      {children}
      {count}
    </span>
  );
}

export function CardFoot({
  card,
  stage,
  feature,
}: Shown & Readonly<{ feature: boolean }>) {
  return (
    <span className="board-card__foot">
      <CardNote card={card} stage={stage} feature={feature} />
      <CardCount count={card.imageCount} one="image">
        <ImageIcon />
      </CardCount>
      <CardCount count={card.commentCount} one="comment">
        <CommentIcon />
      </CardCount>
      <CardPerson card={card} />
    </span>
  );
}

export function BoardCardItem({
  card,
  stage,
  feature,
  busy,
  dragging,
  landed,
  onOpen,
  onDragStart,
  onDragEnd,
}: Shown &
  Readonly<{
    feature: boolean;
    busy: boolean;
    dragging: boolean;
    landed: boolean;
    onOpen: () => void;
    onDragStart: (event: DragEvent<HTMLElement>) => void;
    onDragEnd: () => void;
  }>) {
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- the title is a button for the keyboard, the whole card is a larger target for the pointer
    <li
      className="board-card"
      data-busy={busy || undefined}
      data-dragging={dragging || undefined}
      data-landed={landed || undefined}
      data-stage={stage}
      draggable={card.moveStages.length > 0 && !busy}
      onClick={onOpen}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <button type="button" className="board-card__title board-title">
        <CardTitle card={card} stage={stage} />
      </button>
      <CardFoot card={card} stage={stage} feature={feature} />
    </li>
  );
}
