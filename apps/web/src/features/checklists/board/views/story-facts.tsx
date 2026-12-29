'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

import {
  BACKLOG_PRIORITIES,
  DUE_DATE_SAVE_DELAY_MS,
  isCompleteDueDate,
  priorityLabel,
  todayDateOnly,
} from '../../model/backlog-schedule-rules';
import {
  assigneeChoices,
  columnChoices,
  personInitials,
  personLabel,
  personName,
  type BoardCard,
  type ProjectBoard,
} from '../../model/board-rules';
import {
  needsTestIdentifier,
  VERIFICATION_TYPE_OPTIONS,
} from '../../model/checklist-rules';
import type { ChecklistVerificationType } from '../../model/checklist-types';
import type {
  BacklogPriority,
  RequirementItem,
} from '../../model/requirement-types';
import { dueText, qaResultText } from '../../model/story-panel-rules';
import type { ProjectBoardViewModel } from '../view-models/use-project-board-view-model';
import type { StoryEditing } from '../view-models/use-story-editing';
import { DownIcon, UrgentIcon } from './board-icons';

type Tone = 'good' | 'bad' | 'none';

function Fact({
  label,
  shown,
  tone,
  children,
}: Readonly<{
  label: string;
  shown: ReactNode;
  tone?: Tone | undefined;
  children?: ReactNode;
}>) {
  if (!children)
    return (
      <div className="story-fact">
        <span className="story-fact__label">{label}</span>
        <span className="story-fact__value" data-tone={tone}>
          {shown}
        </span>
      </div>
    );
  return (
    <label className="story-fact">
      <span className="story-fact__label">{label}</span>
      <span className="story-fact__value" data-tone={tone} data-editable="true">
        <span className="story-fact__shown" aria-hidden="true">
          {shown}
        </span>
        <DownIcon />
        {children}
      </span>
    </label>
  );
}

interface Choice {
  value: string;
  label: string;
}

function FactSelect({
  value,
  choices,
  busy,
  onChoose,
}: Readonly<{
  value: string;
  choices: readonly Choice[];
  busy: boolean;
  onChoose: (value: string) => void;
}>) {
  return (
    <select
      className="story-fact__control"
      value={value}
      disabled={busy}
      onChange={(event) => onChoose(event.target.value)}
    >
      {choices.map((choice) => (
        <option key={choice.value} value={choice.value}>
          {choice.label}
        </option>
      ))}
    </select>
  );
}

type Shown = Readonly<{
  vm: ProjectBoardViewModel;
  board: ProjectBoard;
  card: BoardCard;
  busy: boolean;
}>;

function StatusFact({ vm, board, card, busy }: Shown) {
  const column = board.columns.find(({ id }) => id === card.columnId);
  const choices = columnChoices(card, board.columns);
  return (
    <div className="story-fact__status" data-color={column?.color}>
      <Fact
        label="Status"
        shown={
          <>
            <span className="board-dot" aria-hidden="true" />
            {column?.name}
          </>
        }
      >
        {choices.length > 1 ? (
          <FactSelect
            value={card.columnId}
            choices={choices.map(({ id, name }) => ({
              value: id,
              label: name,
            }))}
            busy={busy}
            onChoose={(columnId) => vm.move(card.id, columnId)}
          />
        ) : null}
      </Fact>
    </div>
  );
}

function PersonFact({ vm, board, card, busy }: Shown) {
  const { assignee } = card;
  return (
    <Fact
      label="Assigned to"
      tone={assignee ? undefined : 'none'}
      shown={
        assignee ? (
          <>
            <span className="board-person" aria-hidden="true">
              {personInitials(assignee)}
            </span>
            {personName(assignee)}
          </>
        ) : (
          'Nobody'
        )
      }
    >
      {board.permissions.canAssign ? (
        <FactSelect
          value={assignee?.id ?? ''}
          choices={[
            { value: '', label: 'Nobody' },
            ...assigneeChoices(board.people, assignee).map(
              (person, _, people) => ({
                value: person.id,
                label: personLabel(person, people),
              }),
            ),
          ]}
          busy={busy}
          onChoose={(id) => vm.assign(card.id, id)}
        />
      ) : null}
    </Fact>
  );
}

function PriorityFact({
  vm,
  card,
  busy,
  canEdit,
}: Shown & Readonly<{ canEdit: boolean }>) {
  const urgent = card.priority === 'urgent';
  return (
    <Fact
      label="Priority"
      tone={urgent ? 'bad' : card.priority ? undefined : 'none'}
      shown={
        <>
          {urgent ? <UrgentIcon /> : null}
          {card.priority ? priorityLabel(card.priority) : 'None'}
        </>
      }
    >
      {canEdit ? (
        <FactSelect
          value={card.priority ?? ''}
          choices={[
            { value: '', label: 'None' },
            ...BACKLOG_PRIORITIES.map((priority) => ({
              value: priority,
              label: priorityLabel(priority),
            })),
          ]}
          busy={busy}
          onChoose={(priority) =>
            vm.schedule(card.id, {
              priority: (priority as BacklogPriority) || null,
            })
          }
        />
      ) : null}
    </Fact>
  );
}

function useDueDate(vm: ProjectBoardViewModel, card: BoardCard) {
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function save(value: string) {
    window.clearTimeout(timer.current);
    if (!isCompleteDueDate(value)) return;
    setDraft(null);
    if ((value || null) !== card.dueDate)
      vm.schedule(card.id, { dueDate: value || null });
  }

  function change(value: string) {
    window.clearTimeout(timer.current);
    if (!isCompleteDueDate(value)) return;
    setDraft(value);
    timer.current = window.setTimeout(
      () => save(value),
      DUE_DATE_SAVE_DELAY_MS,
    );
  }

  return {
    dueDate: draft === null ? card.dueDate : draft || null,
    change,
    save,
  };
}

function DueFact({
  vm,
  board,
  card,
  busy,
  canEdit,
}: Shown & Readonly<{ canEdit: boolean }>) {
  const stage =
    board.columns.find(({ id }) => id === card.columnId)?.stage ?? 'todo';
  const { dueDate, change, save } = useDueDate(vm, card);
  const due = dueText({ dueDate }, stage, todayDateOnly());
  return (
    <Fact
      label="Due date"
      tone={due ? (due.late ? 'bad' : undefined) : 'none'}
      shown={due?.text ?? 'None'}
    >
      {canEdit ? (
        <input
          key={card.dueDate ?? ''}
          className="story-fact__control"
          type="date"
          defaultValue={card.dueDate ?? ''}
          disabled={busy}
          onClick={(event) => event.currentTarget.showPicker?.()}
          onChange={(event) => change(event.target.value)}
          onBlur={(event) => save(event.target.value)}
        />
      ) : null}
    </Fact>
  );
}

function CheckFact({
  item,
  editing,
}: Readonly<{ item: RequirementItem; editing: StoryEditing | null }>) {
  const type =
    editing?.part === 'test'
      ? editing.draft.verificationType
      : item.verificationType;
  return (
    <>
      <Fact
        label="QA check"
        shown={
          VERIFICATION_TYPE_OPTIONS.find(({ value }) => value === type)?.label
        }
      >
        {editing ? (
          <FactSelect
            value={type}
            choices={VERIFICATION_TYPE_OPTIONS}
            busy={editing.saving}
            onChoose={(value) =>
              editing.setCheck(value as ChecklistVerificationType)
            }
          />
        ) : null}
      </Fact>
      {needsTestIdentifier(item.verificationType) &&
      editing?.part !== 'test' ? (
        <div className="story-fact">
          <span className="story-fact__label">Test</span>
          <span className="story-fact__value">
            <code>{item.testIdentifier ?? 'Not named yet'}</code>
            {editing ? (
              <button
                type="button"
                className="story-edit__open"
                onClick={() => editing.start('test')}
              >
                Edit
              </button>
            ) : null}
          </span>
        </div>
      ) : null}
    </>
  );
}

export function StoryFacts({
  vm,
  board,
  card,
  item,
  canEdit,
  editing,
}: Readonly<{
  vm: ProjectBoardViewModel;
  board: ProjectBoard;
  card: BoardCard;
  item: RequirementItem | null;
  canEdit: boolean;
  editing: StoryEditing | null;
}>) {
  const shown = { vm, board, card, busy: vm.busyIds.includes(card.id) };
  const result = qaResultText(card.qaResult);
  return (
    <div className="story-facts">
      <StatusFact {...shown} />
      <PersonFact {...shown} />
      <PriorityFact {...shown} canEdit={canEdit} />
      <DueFact {...shown} canEdit={canEdit} />
      {item ? <CheckFact item={item} editing={editing} /> : null}
      {result ? (
        <Fact label="QA result" shown={result.text} tone={result.tone} />
      ) : null}
    </div>
  );
}
