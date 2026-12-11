'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { checklistsRepository } from '../../data/checklists-repository';
import {
  checklistErrorMessage,
  isArchived,
  sortChecklists,
  upsertChecklist,
} from '../../model/checklist-rules';
import type {
  ChecklistsStatus,
  QaChecklist,
  QaChecklistListResponse,
} from '../../model/checklist-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type ChecklistScreen =
  | { kind: 'list' }
  | { kind: 'view'; checklistId: string }
  | { kind: 'edit'; checklistId: string }
  | { kind: 'create' };

export interface WorkspaceChecklistsViewModel {
  status: ChecklistsStatus;
  error: string | null;
  checklists: QaChecklist[];
  canManage: boolean;
  now: number;
  showArchived: boolean;
  setShowArchived: (value: boolean) => void;
  screen: ChecklistScreen;
  selected: QaChecklist | null;
  openChecklist: (checklistId: string) => void;
  editChecklist: (checklistId: string) => void;
  startCreate: () => void;
  backToList: () => void;
  reload: () => void;
  applySaved: (checklist: QaChecklist) => void;
  applyShared: (checklist: QaChecklist) => void;
  applyArchived: (checklist: QaChecklist) => void;
}

interface LoadResult {
  key: string;
  data: QaChecklistListResponse | null;
  error: string | null;
}

const LOAD_ERROR = 'QA checklists could not be loaded. Try again in a moment.';

function initialScreen(
  checklistId: string | null | undefined,
): ChecklistScreen {
  return checklistId ? { kind: 'view', checklistId } : { kind: 'list' };
}

function screenChecklistId(screen: ChecklistScreen): string | null {
  return screen.kind === 'view' || screen.kind === 'edit'
    ? screen.checklistId
    : null;
}

function loadStatus(result: LoadResult | null): ChecklistsStatus {
  if (!result) return 'loading';
  return result.error ? 'error' : 'ready';
}

function resolveScreen(
  screen: ChecklistScreen,
  status: ChecklistsStatus,
  selected: QaChecklist | null,
  canManage: boolean,
): ChecklistScreen {
  if (screen.kind === 'create') return canManage ? screen : { kind: 'list' };
  if (screen.kind === 'list' || status !== 'ready') return screen;
  if (!selected) return { kind: 'list' };
  if (screen.kind === 'edit' && (!canManage || isArchived(selected))) {
    return { kind: 'view', checklistId: selected.id };
  }
  return screen;
}

export function useWorkspaceChecklistsViewModel(options: {
  workspaceId: string;
  enabled: boolean;
  initialChecklistId?: string | null;
}): WorkspaceChecklistsViewModel {
  const { workspaceId, enabled, initialChecklistId } = options;
  const [showArchived, setShowArchived] = useState(false);
  const [now] = useState(() => Date.now());
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<LoadResult | null>(null);
  const [screenState, setScreenState] = useState<{
    workspaceId: string;
    screen: ChecklistScreen;
  }>(() => ({ workspaceId, screen: initialScreen(initialChecklistId) }));
  const requests = useLatestRequestSequence();

  const key = `${workspaceId}|${String(showArchived)}|${String(nonce)}`;

  useEffect(() => {
    if (!enabled || !workspaceId) return;
    const lease = requests.begin();
    checklistsRepository
      .listForWorkspace(workspaceId, { includeArchived: showArchived })
      .then((data) => {
        if (lease.isCurrent()) setResult({ key, data, error: null });
      })
      .catch((cause: unknown) => {
        if (!lease.isCurrent()) return;
        setResult({
          key,
          data: null,
          error: checklistErrorMessage(cause, LOAD_ERROR),
        });
      });
    return () => lease.cancel();
  }, [enabled, workspaceId, showArchived, key, requests]);

  const current = result?.key === key ? result : null;
  const status = loadStatus(current);
  const canManage = current?.data?.canManage === true;
  const checklists = useMemo(
    () => sortChecklists(current?.data?.items ?? []),
    [current],
  );

  const rawScreen =
    screenState.workspaceId === workspaceId
      ? screenState.screen
      : { kind: 'list' as const };
  const selectedId = screenChecklistId(rawScreen);
  const selected = checklists.find((item) => item.id === selectedId) ?? null;
  const screen = resolveScreen(rawScreen, status, selected, canManage);

  const setScreen = useCallback(
    (next: ChecklistScreen) => setScreenState({ workspaceId, screen: next }),
    [workspaceId],
  );

  const patchItems = useCallback(
    (update: (items: QaChecklist[]) => QaChecklist[]) => {
      setResult((previous) => {
        if (!previous?.data) return previous;
        return {
          ...previous,
          data: { ...previous.data, items: update(previous.data.items) },
        };
      });
    },
    [],
  );

  return {
    status,
    error: current?.error ?? null,
    checklists,
    canManage,
    now,
    showArchived,
    setShowArchived,
    screen,
    selected,
    openChecklist: (checklistId) => setScreen({ kind: 'view', checklistId }),
    editChecklist: (checklistId) => setScreen({ kind: 'edit', checklistId }),
    startCreate: () => setScreen({ kind: 'create' }),
    backToList: () => setScreen({ kind: 'list' }),
    reload: () => setNonce((value) => value + 1),
    applySaved: (checklist) => {
      patchItems((items) => upsertChecklist(items, checklist));
      setScreen({ kind: 'view', checklistId: checklist.id });
    },
    applyShared: (checklist) =>
      patchItems((items) => upsertChecklist(items, checklist)),
    applyArchived: (checklist) => {
      patchItems((items) =>
        showArchived
          ? upsertChecklist(items, checklist)
          : items.filter((item) => item.id !== checklist.id),
      );
      setScreen({ kind: 'list' });
    },
  };
}
