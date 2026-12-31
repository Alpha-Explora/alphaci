'use client';

import { useEffect, useRef } from 'react';

import {
  needsTestIdentifier,
  testIdentifierPlaceholder,
} from '../../model/checklist-rules';
import {
  ACCEPTANCE_CRITERIA_MAX,
  REQUIREMENT_ITEM_TITLE_MAX,
} from '../../model/requirement-rules';
import { CRITERIA_PLACEHOLDER } from '../../requirements';
import type { StoryEditing } from '../view-models/use-story-editing';
import { CriteriaList } from './criteria-list';

function StoryEditor({
  editing,
  label,
  value,
  rows,
  max,
  placeholder,
  oneLine = false,
  onChange,
}: Readonly<{
  editing: StoryEditing;
  label: string;
  value: string;
  rows: number;
  max?: number;
  placeholder?: string;
  oneLine?: boolean;
  onChange: (value: string) => void;
}>) {
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const field = input.current;
    const panel = field?.closest<HTMLElement>('[role="dialog"]');
    field?.focus();
    field?.setSelectionRange(field.value.length, field.value.length);
    return () => {
      if (document.activeElement === document.body) panel?.focus();
    };
  }, []);
  return (
    <form
      className="story-edit"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        editing.save();
      }}
    >
      <textarea
        ref={input}
        aria-label={label}
        rows={rows}
        value={value}
        maxLength={max}
        placeholder={placeholder}
        disabled={editing.saving}
        onChange={(event) =>
          onChange(
            oneLine
              ? event.target.value.replaceAll(/\s*\n\s*/g, ' ')
              : event.target.value,
          )
        }
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            editing.cancel();
          } else if (event.key === 'Enter' && (oneLine || event.ctrlKey)) {
            event.preventDefault();
            editing.save();
          }
        }}
      />
      {editing.error ? (
        <p className="story-edit__error" role="alert">
          {editing.error}
        </p>
      ) : null}
      <div className="story-edit__actions">
        <button
          type="submit"
          className="primary-button"
          disabled={editing.saving}
        >
          {editing.saving ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          className="tool-button"
          disabled={editing.saving}
          onClick={editing.cancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function StoryTitle({
  id,
  title,
  editing,
}: Readonly<{ id: string; title: string; editing: StoryEditing | null }>) {
  const open = editing?.part === 'title';
  return (
    <>
      <h2 className={open ? 'sr-only' : 'story-panel__title'} id={id}>
        {editing && !open ? (
          <button
            type="button"
            title="Click to edit"
            onClick={() => editing.start('title')}
          >
            {title}
          </button>
        ) : (
          title
        )}
      </h2>
      {open ? (
        <StoryEditor
          editing={editing}
          label="Title"
          value={editing.draft.title}
          rows={2}
          max={REQUIREMENT_ITEM_TITLE_MAX}
          oneLine
          onChange={(value) => editing.change({ title: value })}
        />
      ) : null}
    </>
  );
}

export function StoryTest({
  editing,
}: Readonly<{ editing: StoryEditing | null }>) {
  if (editing?.part !== 'test') return null;
  const { verificationType, testIdentifier } = editing.draft;
  if (!needsTestIdentifier(verificationType)) return null;
  return (
    <StoryEditor
      editing={editing}
      label="Test"
      value={testIdentifier}
      rows={1}
      placeholder={testIdentifierPlaceholder(verificationType)}
      oneLine
      onChange={(value) => editing.change({ testIdentifier: value })}
    />
  );
}

function CriteriaText({
  criteria,
  editing,
}: Readonly<{ criteria: string | null; editing: StoryEditing | null }>) {
  if (!editing)
    return criteria ? (
      <CriteriaList criteria={criteria} />
    ) : (
      <p className="story-panel__text">None written yet.</p>
    );
  if (!criteria)
    return (
      <button
        type="button"
        className="story-edit__open"
        onClick={() => editing.start('criteria')}
      >
        Add acceptance criteria
      </button>
    );
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the Edit button beside the heading is for the keyboard, the text is a larger target for the pointer
    <div
      className="story-panel__text"
      data-editable="true"
      onClick={() => {
        if (!window.getSelection()?.toString()) editing.start('criteria');
      }}
    >
      <CriteriaList criteria={criteria} />
    </div>
  );
}

export function StoryCriteria({
  criteria,
  editing,
}: Readonly<{ criteria: string | null; editing: StoryEditing | null }>) {
  const open = editing?.part === 'criteria';
  return (
    <section className="story-panel__section">
      <header>
        <h3>Acceptance criteria</h3>
        {editing && criteria && !open ? (
          <button
            type="button"
            className="story-edit__open"
            aria-label="Edit acceptance criteria"
            onClick={() => editing.start('criteria')}
          >
            Edit
          </button>
        ) : null}
      </header>
      {open ? (
        <StoryEditor
          editing={editing}
          label="Acceptance criteria"
          value={editing.draft.acceptanceCriteria}
          rows={Math.min(
            12,
            Math.max(
              4,
              editing.draft.acceptanceCriteria.split('\n').length + 1,
            ),
          )}
          max={ACCEPTANCE_CRITERIA_MAX}
          placeholder={CRITERIA_PLACEHOLDER}
          onChange={(value) => editing.change({ acceptanceCriteria: value })}
        />
      ) : (
        <CriteriaText criteria={criteria} editing={editing} />
      )}
    </section>
  );
}
