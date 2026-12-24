'use client';

import './requirements.css';
import './story-test-cases.css';

import type { FormEvent } from 'react';

import {
  needsTestIdentifier,
  testIdentifierPlaceholder,
  VERIFICATION_TYPE_OPTIONS,
} from '../../model/checklist-rules';
import type { ChecklistVerificationType } from '../../model/checklist-types';
import {
  ACCEPTANCE_CRITERIA_MAX,
  REQUIREMENT_ITEM_TITLE_MAX,
} from '../../model/requirement-rules';
import type {
  RequirementItem,
  RequirementItemDraft,
} from '../../model/requirement-types';
import type { RequirementItemsViewModel } from '../view-models/use-requirement-items-view-model';
import { ArrowDownIcon, ArrowUpIcon } from './requirement-icons';

export function ItemForm({
  vm,
  itemLabel,
  submitLabel,
}: Readonly<{
  vm: RequirementItemsViewModel;
  itemLabel: string;
  submitLabel: string;
}>) {
  const saving = vm.status === 'saving';
  const draft = vm.draft;
  const formError =
    vm.error &&
    (vm.editing?.mode === 'add'
      ? vm.error.itemId === null
      : vm.error.itemId !== null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void vm.submit();
  }

  function set(patch: Partial<RequirementItemDraft>) {
    vm.updateDraft(patch);
  }

  return (
    <form className="rq-item-form" onSubmit={handleSubmit} noValidate>
      <label className="hier-field">
        <span className="hier-field-label">{itemLabel}</span>
        <input
          className="hier-input"
          value={draft.title}
          maxLength={REQUIREMENT_ITEM_TITLE_MAX + 20}
          disabled={saving}
          placeholder={
            itemLabel === 'User story'
              ? 'As a shopper, I can pay with a saved card'
              : 'Every endpoint rejects requests without a session'
          }
          onChange={(event) => set({ title: event.target.value })}
        />
      </label>
      <label className="hier-field">
        <span className="hier-field-label">Acceptance criteria (optional)</span>
        <textarea
          className="hier-textarea"
          rows={3}
          value={draft.acceptanceCriteria}
          maxLength={ACCEPTANCE_CRITERIA_MAX + 100}
          disabled={saving}
          placeholder={
            'Given a saved card\nWhen I pay\nThen the order is confirmed'
          }
          onChange={(event) => set({ acceptanceCriteria: event.target.value })}
        />
      </label>
      <div className="rq-item-form__row">
        <label className="hier-field">
          <span className="hier-field-label">How QA verifies it</span>
          <select
            className="hier-select"
            value={draft.verificationType}
            disabled={saving}
            onChange={(event) =>
              set({
                verificationType: event.target
                  .value as ChecklistVerificationType,
              })
            }
          >
            {VERIFICATION_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {needsTestIdentifier(draft.verificationType) ? (
          <label className="hier-field">
            <span className="hier-field-label">Test</span>
            <input
              className="hier-input"
              value={draft.testIdentifier}
              disabled={saving}
              placeholder={testIdentifierPlaceholder(draft.verificationType)}
              onChange={(event) => set({ testIdentifier: event.target.value })}
            />
          </label>
        ) : null}
      </div>
      {vm.validationError ? (
        <p className="rq-form-error" role="alert">
          {vm.validationError}
        </p>
      ) : null}
      {formError && vm.error ? (
        <p className="rq-form-error" role="alert">
          {vm.error.message}
        </p>
      ) : null}
      <div className="rq-item-form__actions">
        <button type="submit" className="primary-button" disabled={saving}>
          {saving ? 'Saving…' : submitLabel}
        </button>
        <button
          type="button"
          className="ghost-button"
          disabled={saving}
          onClick={vm.cancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function StoryActions({
  item,
  index,
  count,
  vm,
}: Readonly<{
  item: RequirementItem;
  index: number;
  count: number;
  vm: RequirementItemsViewModel;
}>) {
  const busy = vm.status === 'saving';
  if (vm.confirmDeleteId === item.id) {
    return (
      <span
        className="rq-item__actions"
        role="group"
        aria-label={`Delete ${item.title}?`}
      >
        <span className="rq-item__confirm">
          Delete it? QA testing under way keeps its copy.
        </span>
        <button
          type="button"
          className="hier-btn-danger"
          disabled={busy}
          onClick={() => void vm.confirmDelete(item)}
        >
          {busy && vm.busyItemId === item.id ? 'Deleting…' : 'Delete'}
        </button>
        <button
          type="button"
          className="rq-link"
          disabled={busy}
          onClick={vm.cancelDelete}
        >
          Keep it
        </button>
      </span>
    );
  }
  return (
    <span className="rq-item__actions">
      <button
        type="button"
        className="rq-icon-button"
        disabled={busy || index === 0}
        onClick={() => void vm.move(item, -1)}
        aria-label={`Move ${item.title} up`}
        title="Move up"
      >
        <ArrowUpIcon />
      </button>
      <button
        type="button"
        className="rq-icon-button"
        disabled={busy || index === count - 1}
        onClick={() => void vm.move(item, 1)}
        aria-label={`Move ${item.title} down`}
        title="Move down"
      >
        <ArrowDownIcon />
      </button>
      <button
        type="button"
        className="rq-link"
        disabled={busy}
        onClick={() => vm.startEdit(item)}
      >
        Edit
      </button>
      <button
        type="button"
        className="rq-link rq-link--danger"
        disabled={busy}
        onClick={() => vm.askDelete(item)}
      >
        Delete
      </button>
    </span>
  );
}

export function StoryTestCases({ item }: Readonly<{ item: RequirementItem }>) {
  const total = item.testCategories.reduce(
    (sum, category) => sum + category.testCases.length,
    0,
  );
  if (total === 0) return null;
  return (
    <details className="rq-tests">
      <summary className="rq-tests__summary">
        QA test cases ({String(total)})
      </summary>
      {item.testCategories
        .filter((category) => category.testCases.length > 0)
        .map((category) => (
          <div key={category.id} className="rq-tests__category">
            <p className="rq-tests__category-name">{category.name}</p>
            <ul className="rq-tests__list">
              {category.testCases.map((testCase) => (
                <li key={testCase.id}>
                  {testCase.title}
                  {testCase.expectedResult ? (
                    <span className="rq-tests__expected">
                      {' '}
                      Expected: {testCase.expectedResult}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
    </details>
  );
}
