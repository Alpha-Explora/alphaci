'use client';

import { useState } from 'react';

import { useProjectChecklistsViewModel } from '../../project';
import type {
  ChecklistsStatus,
  QaChecklist,
} from '../../model/checklist-types';

export interface StudioChecklistsViewModel {
  status: ChecklistsStatus;
  error: string | null;
  checklists: QaChecklist[];
  selected: QaChecklist | null;
  select: (checklistId: string) => void;
  reload: () => void;
}

export function useStudioChecklistsViewModel(options: {
  projectId: string;
  enabled: boolean;
}): StudioChecklistsViewModel {
  const list = useProjectChecklistsViewModel(options);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected =
    list.checklists.find((checklist) => checklist.id === selectedId) ??
    list.checklists[0] ??
    null;

  return {
    status: list.status,
    error: list.error,
    checklists: list.checklists,
    selected,
    select: setSelectedId,
    reload: list.reload,
  };
}
