'use client';

import { useMemo, useState } from 'react';

import { checklistsRepository } from '../../data/checklists-repository';
import {
  blankItemDraft,
  checklistErrorMessage,
  detailsChanged,
  draftFromChecklist,
  isDraftDirty,
  isStaleConflict,
  itemsChanged,
  moveItem as moveDraftItem,
  patchItemByKey,
  removeItemByKey,
  toDetailsInput,
  toItemInputs,
  validateChecklistDraft,
} from '../../model/checklist-rules';
import type {
  ChecklistDraft,
  ChecklistDraftValidation,
  ChecklistItemDraft,
  ChecklistsStatus,
  QaChecklist,
} from '../../model/checklist-types';

export interface ChecklistEditorViewModel {
  status: ChecklistsStatus;
  error: string | null;
  stale: boolean;
  isNew: boolean;
  draft: ChecklistDraft;
  validation: ChecklistDraftValidation;
  dirty: boolean;
  saving: boolean;
  setName: (value: string) => void;
  setDescription: (value: string) => void;
  addItem: () => void;
  updateItem: (
    key: string,
    patch: Partial<Omit<ChecklistItemDraft, 'key'>>,
  ) => void;
  moveItem: (index: number, delta: number) => void;
  removeItem: (key: string) => void;
  save: () => Promise<void>;
}

const SAVE_ERROR = 'The checklist could not be saved. Try again in a moment.';
let nextDraftKey = 0;
const QUIET_VALIDATION: ChecklistDraftValidation = {
  valid: true,
  nameError: null,
  itemErrors: {},
};

async function saveExisting(
  base: QaChecklist,
  draft: ChecklistDraft,
  onStep: (next: QaChecklist) => void,
): Promise<QaChecklist> {
  let current = base;
  if (detailsChanged(draft, current)) {
    current = await checklistsRepository.update(current.id, {
      expectedVersion: current.version,
      ...toDetailsInput(draft),
    });
    onStep(current);
  }
  if (itemsChanged(draft, current)) {
    current = await checklistsRepository.replaceItems(
      current.id,
      current.version,
      toItemInputs(draft.items),
    );
    onStep(current);
  }
  return current;
}

function createChecklist(
  workspaceId: string,
  draft: ChecklistDraft,
): Promise<QaChecklist> {
  return checklistsRepository.create(workspaceId, {
    ...toDetailsInput(draft),
    items: toItemInputs(draft.items),
  });
}

export function useChecklistEditorViewModel(options: {
  workspaceId: string;
  checklist: QaChecklist | null;
  onSaved: (checklist: QaChecklist) => void;
}): ChecklistEditorViewModel {
  const { workspaceId, checklist, onSaved } = options;
  const [draft, setDraft] = useState<ChecklistDraft>(() =>
    draftFromChecklist(checklist),
  );
  const [status, setStatus] = useState<ChecklistsStatus>('ready');
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [base, setBase] = useState<QaChecklist | null>(checklist);

  const fullValidation = useMemo(() => validateChecklistDraft(draft), [draft]);

  function patchItems(
    update: (items: ChecklistItemDraft[]) => ChecklistItemDraft[],
  ) {
    setDraft((current) => ({ ...current, items: update(current.items) }));
  }

  async function save() {
    setAttempted(true);
    if (!fullValidation.valid || status === 'loading') return;
    setStatus('loading');
    setError(null);
    setStale(false);
    try {
      const saved = base
        ? await saveExisting(base, draft, setBase)
        : await createChecklist(workspaceId, draft);
      setStatus('ready');
      onSaved(saved);
    } catch (cause) {
      setStatus('error');
      setError(checklistErrorMessage(cause, SAVE_ERROR));
      setStale(isStaleConflict(cause));
    }
  }

  return {
    status,
    error,
    stale,
    isNew: checklist === null,
    draft,
    validation: attempted ? fullValidation : QUIET_VALIDATION,
    dirty: isDraftDirty(draft, base),
    saving: status === 'loading',
    setName: (value) => setDraft((current) => ({ ...current, name: value })),
    setDescription: (value) =>
      setDraft((current) => ({ ...current, description: value })),
    addItem: () => {
      nextDraftKey += 1;
      const item = blankItemDraft(`new-${String(nextDraftKey)}`);
      patchItems((items) => [...items, item]);
    },
    updateItem: (key, patch) =>
      patchItems((items) => patchItemByKey(items, key, patch)),
    moveItem: (index, delta) =>
      patchItems((items) => moveDraftItem(items, index, delta)),
    removeItem: (key) => patchItems((items) => removeItemByKey(items, key)),
    save,
  };
}
