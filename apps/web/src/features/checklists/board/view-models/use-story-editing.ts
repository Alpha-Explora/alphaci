'use client';

import { useState } from 'react';

import type { BoardCard } from '../../model/board-rules';
import { needsTestIdentifier } from '../../model/checklist-rules';
import type { ChecklistVerificationType } from '../../model/checklist-types';
import { kindCopy } from '../../model/requirement-rules';
import type {
  Requirement,
  RequirementItem,
  RequirementItemDraft,
} from '../../model/requirement-types';
import {
  useRequirementItemsViewModel,
  type ProjectRequirementsViewModel,
  type RequirementItemsViewModel,
} from '../../requirements';

export type StoryPart = 'title' | 'criteria' | 'test';

export interface StoryRecord {
  requirement: Requirement;
  item: RequirementItem;
}

export function storyRecord(
  requirements: ProjectRequirementsViewModel,
  card: BoardCard,
): StoryRecord | null {
  const requirement = [...requirements.functional, ...requirements.system].find(
    ({ id }) => id === card.requirementId,
  );
  const item = requirement?.items.find(({ id }) => id === card.id);
  return requirement && item ? { requirement, item } : null;
}

export interface StoryEditing {
  part: StoryPart | null;
  draft: RequirementItemDraft;
  saving: boolean;
  error: string | null;
  canMoveUp: boolean;
  canMoveDown: boolean;
  confirmingDelete: boolean;
  start: (part: StoryPart) => void;
  change: (patch: Partial<RequirementItemDraft>) => void;
  save: () => void;
  cancel: () => void;
  setCheck: (type: ChecklistVerificationType) => void;
  move: (delta: -1 | 1) => void;
  askDelete: () => void;
  keep: () => void;
  confirmDelete: () => void;
}

export function useStoryEditing({
  story,
  requirements,
  onChanged,
  onDeleted,
}: {
  story: StoryRecord | null;
  requirements: ProjectRequirementsViewModel;
  onChanged: () => void;
  onDeleted: () => void;
}): StoryEditing | null {
  const [part, setPart] = useState<StoryPart>('title');
  const vm = useRequirementItemsViewModel({
    requirement: story?.requirement ?? null,
    itemLabel: kindCopy(story?.requirement.kind ?? 'functional').item,
    onItem: (saved) => {
      requirements.applyItem(saved);
      onChanged();
    },
    onRemoved: (requirementId, itemId) => {
      requirements.removeItem(requirementId, itemId);
      onDeleted();
    },
    onRequirement: requirements.applyRequirement,
  });
  return story ? editingOf(story, vm, part, setPart) : null;
}

function editingOf(
  { requirement, item }: StoryRecord,
  vm: RequirementItemsViewModel,
  part: StoryPart,
  setPart: (part: StoryPart) => void,
): StoryEditing {
  const index = requirement.items.indexOf(item);
  const start = (next: StoryPart) => {
    setPart(next);
    vm.startEdit(item);
  };
  return {
    part: vm.editing ? part : null,
    draft: vm.draft,
    saving: vm.status === 'saving',
    error: vm.validationError ?? vm.error?.message ?? null,
    canMoveUp: index > 0,
    canMoveDown: index < requirement.items.length - 1,
    confirmingDelete: vm.confirmDeleteId === item.id,
    start,
    change: vm.updateDraft,
    save: () => void vm.submit(),
    cancel: vm.cancel,
    setCheck: (verificationType) => {
      if (needsTestIdentifier(verificationType)) {
        start('test');
        vm.updateDraft({ verificationType });
      } else void vm.save(item, { verificationType });
    },
    move: (delta) => void vm.move(item, delta),
    askDelete: () => {
      vm.cancel();
      vm.askDelete(item);
    },
    keep: vm.cancelDelete,
    confirmDelete: () => void vm.confirmDelete(item),
  };
}
