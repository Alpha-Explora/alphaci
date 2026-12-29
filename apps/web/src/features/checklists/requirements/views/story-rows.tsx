'use client';

import {
  useEffect,
  useRef,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';

import { todayDateOnly } from '../../model/backlog-schedule-rules';
import { storyNote } from '../../model/new-story-rules';
import { kindCopy } from '../../model/requirement-rules';
import type {
  RequirementKind,
  StoryPerson,
  StoryRowDraft,
} from '../../model/requirement-types';
import { ChevronDownIcon, PlusIcon, RemoveIcon } from './requirement-icons';
import { PrioritySelect, StoryFields } from './story-fields';

export function isAddCardShortcut(event: KeyboardEvent<HTMLElement>): boolean {
  return event.key === 'Enter' && (event.ctrlKey || event.metaKey);
}

export interface StoryRowsHandlers {
  edit: (index: number, patch: Partial<StoryRowDraft>) => void;
  add: (afterIndex: number) => void;
  remove: (index: number) => void;
  paste: (index: number, pasted: string) => boolean;
}

function StoryDetails({
  name,
  row,
  people,
  onChange,
}: Readonly<{
  name: string;
  row: StoryRowDraft;
  people: readonly StoryPerson[];
  onChange: (patch: Partial<StoryRowDraft>) => void;
}>) {
  if (row.open)
    return (
      <div
        className="rq-details rq-story-row__more"
        role="group"
        aria-label={`Details of ${name}`}
      >
        <StoryFields story={row} people={people} onChange={onChange} />
      </div>
    );
  const note = storyNote(row, people, todayDateOnly());
  return note ? <p className="rq-story-row__note">{note}</p> : null;
}

export function StoryRowsField({
  kind,
  rows,
  people,
  placeholders,
  handlers,
  invalidRow,
  errorId,
}: Readonly<{
  kind: RequirementKind;
  rows: readonly StoryRowDraft[];
  people: readonly StoryPerson[];
  placeholders: readonly string[];
  handlers: StoryRowsHandlers;
  invalidRow: number | null;
  errorId: string;
}>) {
  const copy = kindCopy(kind);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const pendingFocus = useRef<number | null>(null);

  useEffect(() => {
    const at = pendingFocus.current;
    if (at === null) return;
    pendingFocus.current = null;
    inputs.current[at]?.focus();
  });

  function addAfter(index: number) {
    pendingFocus.current = index + 1;
    handlers.add(index);
  }

  function remove(index: number) {
    pendingFocus.current = Math.max(0, Math.min(index, rows.length - 2));
    handlers.remove(index);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (isAddCardShortcut(event)) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      addAfter(index);
    } else if (
      event.key === 'Backspace' &&
      rows[index].title === '' &&
      rows.length > 1
    ) {
      event.preventDefault();
      pendingFocus.current = Math.max(0, index - 1);
      handlers.remove(index);
    }
  }

  function onPaste(event: ClipboardEvent<HTMLInputElement>, index: number) {
    if (handlers.paste(index, event.clipboardData.getData('text')))
      event.preventDefault();
  }

  return (
    <fieldset className="hier-field rq-story-rows" data-kind={kind}>
      <legend className="hier-field-label">{copy.items} (optional)</legend>
      <ol className="rq-story-rows__list">
        {rows.map((row, index) => {
          const name = `${copy.item.toLowerCase()} ${index + 1}`;
          const change = (patch: Partial<StoryRowDraft>) =>
            handlers.edit(index, patch);
          return (
            <li className="rq-story-row" key={index}>
              <span className="rq-story-row__number" aria-hidden="true">
                {index + 1}
              </span>
              <input
                ref={(element) => {
                  inputs.current[index] = element;
                }}
                className="hier-input rq-story-row__input"
                aria-label={`${copy.item} ${index + 1}`}
                aria-invalid={invalidRow === index ? true : undefined}
                aria-describedby={invalidRow === index ? errorId : undefined}
                value={row.title}
                placeholder={placeholders[index] ?? ''}
                onChange={(event) => change({ title: event.target.value })}
                onKeyDown={(event) => onKeyDown(event, index)}
                onPaste={(event) => onPaste(event, index)}
              />
              {kind === 'functional' ? (
                <>
                  <PrioritySelect
                    value={row.priority}
                    label={`Priority of ${name}`}
                    none="Priority"
                    onChange={change}
                  />
                  <button
                    type="button"
                    className="rq-story-row__button"
                    aria-label={`More for ${name}`}
                    aria-expanded={row.open}
                    onClick={() => change({ open: !row.open })}
                  >
                    <ChevronDownIcon />
                  </button>
                </>
              ) : null}
              <button
                type="button"
                className="rq-story-row__button rq-story-row__remove"
                aria-label={`Remove ${name}`}
                disabled={rows.length === 1 && row.title === ''}
                onClick={() => remove(index)}
              >
                <RemoveIcon />
              </button>
              <StoryDetails
                name={name}
                row={row}
                people={people}
                onChange={change}
              />
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className="rq-add"
        onClick={() => addAfter(rows.length - 1)}
      >
        <PlusIcon /> {copy.addItem}
      </button>
    </fieldset>
  );
}
