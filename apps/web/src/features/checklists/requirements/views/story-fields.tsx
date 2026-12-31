'use client';

import { useId } from 'react';

import {
  BACKLOG_PRIORITIES,
  priorityLabel,
} from '../../model/backlog-schedule-rules';
import { personLabel } from '../../model/board-rules';
import {
  needsTestIdentifier,
  testIdentifierPlaceholder,
  VERIFICATION_TYPE_OPTIONS,
} from '../../model/checklist-rules';
import {
  ACCEPTANCE_CRITERIA_MAX,
  TEST_IDENTIFIER_MAX,
} from '../../model/requirement-rules';
import type { StoryDraft, StoryPerson } from '../../model/requirement-types';

type Change = (patch: Partial<StoryDraft>) => void;

export function PrioritySelect({
  id,
  value,
  label,
  none,
  onChange,
}: Readonly<{
  id?: string;
  value: StoryDraft['priority'];
  label?: string;
  none: string;
  onChange: Change;
}>) {
  return (
    <select
      id={id}
      className="hier-select"
      aria-label={label}
      value={value}
      onChange={(event) =>
        onChange({ priority: event.target.value as StoryDraft['priority'] })
      }
    >
      <option value="">{none}</option>
      {BACKLOG_PRIORITIES.map((priority) => (
        <option key={priority} value={priority}>
          {priorityLabel(priority)}
        </option>
      ))}
    </select>
  );
}

export const CRITERIA_PLACEHOLDER =
  'The order is confirmed\nThe card is saved for next time\nA declined card shows the reason';

export function CriteriaField({
  value,
  rows = 4,
  onChange,
}: Readonly<{ value: string; rows?: number; onChange: Change }>) {
  const hintId = useId();
  return (
    <label className="hier-field rq-details__wide">
      <span className="hier-field-label">Acceptance criteria (optional)</span>
      <textarea
        className="hier-textarea"
        aria-describedby={hintId}
        rows={rows}
        value={value}
        maxLength={ACCEPTANCE_CRITERIA_MAX}
        placeholder={CRITERIA_PLACEHOLDER}
        onChange={(event) =>
          onChange({ acceptanceCriteria: event.target.value })
        }
      />
      <small className="rq-details__hint" id={hintId}>
        One result per line. QA checks each line.
      </small>
    </label>
  );
}

interface FieldsProps {
  story: StoryDraft;
  people: readonly StoryPerson[];
  onChange: Change;
}

export function StoryFields(props: Readonly<FieldsProps>) {
  return (
    <>
      <StoryPlanFields {...props} />
      <CriteriaField
        value={props.story.acceptanceCriteria}
        onChange={props.onChange}
      />
    </>
  );
}

export function StoryPlanFields({
  story,
  people,
  onChange,
}: Readonly<FieldsProps>) {
  return (
    <>
      {people.length > 0 ? (
        <label className="hier-field">
          <span className="hier-field-label">Assigned to</span>
          <select
            className="hier-select"
            value={story.assigneeId}
            onChange={(event) => onChange({ assigneeId: event.target.value })}
          >
            <option value="">Nobody</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {personLabel(person, people)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="hier-field">
        <span className="hier-field-label">Due date</span>
        <input
          className="hier-input"
          type="date"
          min="2000-01-01"
          max="2999-12-31"
          value={story.dueDate}
          onChange={(event) => onChange({ dueDate: event.target.value })}
        />
      </label>
      <label className="hier-field">
        <span className="hier-field-label">QA check</span>
        <select
          className="hier-select"
          value={story.verificationType}
          onChange={(event) =>
            onChange({
              verificationType: event.target
                .value as StoryDraft['verificationType'],
            })
          }
        >
          {VERIFICATION_TYPE_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {needsTestIdentifier(story.verificationType) ? (
        <label className="hier-field rq-details__wide">
          <span className="hier-field-label">Test</span>
          <input
            className="hier-input"
            value={story.testIdentifier}
            maxLength={TEST_IDENTIFIER_MAX}
            placeholder={testIdentifierPlaceholder(story.verificationType)}
            onChange={(event) =>
              onChange({ testIdentifier: event.target.value })
            }
          />
        </label>
      ) : null}
    </>
  );
}
