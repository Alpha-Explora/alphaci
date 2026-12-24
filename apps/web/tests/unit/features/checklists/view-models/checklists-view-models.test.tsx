import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { checklistsRepository } from '../../../../../src/features/checklists/data/checklists-repository';
import type { QaChecklist } from '../../../../../src/features/checklists/model/checklist-types';
import {
  useWorkspaceChecklistsViewModel,
  type WorkspaceChecklistsViewModel,
} from '../../../../../src/features/checklists/manage/view-models/use-workspace-checklists-view-model';
import { apiError, checklist } from '../checklist-fixtures';

jest.mock(
  '../../../../../src/features/checklists/data/checklists-repository',
  () => ({
    checklistsRepository: {
      listForWorkspace: jest.fn(),
      listForProject: jest.fn(),
      get: jest.fn(),
    },
  }),
);

const repo = checklistsRepository as jest.Mocked<typeof checklistsRepository>;

let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  jest.clearAllMocks();
});

function renderHook<T>(useHook: () => T): () => T {
  let latest: T | undefined;
  const record = (value: T) => {
    latest = value;
  };
  function Probe({ onRender }: { onRender: (value: T) => void }) {
    onRender(useHook());
    return null;
  }
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<Probe onRender={record} />));
  return () => latest as T;
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('useWorkspaceChecklistsViewModel', () => {
  it("loads the team's checklists and reports canManage from the server", async () => {
    repo.listForWorkspace.mockResolvedValue({
      items: [checklist()],
      canManage: true,
    });
    const vm = renderHook<WorkspaceChecklistsViewModel>(() =>
      useWorkspaceChecklistsViewModel({ workspaceId: 'ws-1', enabled: true }),
    );
    expect(vm().status).toBe('loading');
    await flush();
    expect(vm().status).toBe('ready');
    expect(vm().checklists).toHaveLength(1);
    expect(vm().canManage).toBe(true);
    expect(repo.listForWorkspace).toHaveBeenCalledWith('ws-1', {
      includeArchived: false,
    });
  });

  it('surfaces a display string when the list fails', async () => {
    repo.listForWorkspace.mockRejectedValue(apiError(500));
    const vm = renderHook(() =>
      useWorkspaceChecklistsViewModel({ workspaceId: 'ws-1', enabled: true }),
    );
    await flush();
    expect(vm().status).toBe('error');
    expect(vm().error).toMatch(/could not be loaded/);
  });

  it('opens a deep-linked checklist, and falls back to the list when it is not there', async () => {
    repo.listForWorkspace.mockResolvedValue({
      items: [checklist()],
      canManage: false,
    });
    const vm = renderHook(() =>
      useWorkspaceChecklistsViewModel({
        workspaceId: 'ws-1',
        enabled: true,
        initialChecklistId: 'cl-1',
      }),
    );
    await flush();
    expect(vm().screen).toEqual({ kind: 'view', checklistId: 'cl-1' });
    expect(vm().selected?.id).toBe('cl-1');

    act(() => vm().openChecklist('missing'));
    expect(vm().screen).toEqual({ kind: 'list' });
  });

  it('goes back to the list from a checklist', async () => {
    repo.listForWorkspace.mockResolvedValue({
      items: [checklist()],
      canManage: true,
    });
    const vm = renderHook(() =>
      useWorkspaceChecklistsViewModel({ workspaceId: 'ws-1', enabled: true }),
    );
    await flush();
    act(() => vm().openChecklist('cl-1'));
    expect(vm().selected?.id).toBe('cl-1');
    act(() => vm().backToList());
    expect(vm().screen).toEqual({ kind: 'list' });
  });

  it('re-reads with archived checklists when asked', async () => {
    repo.listForWorkspace.mockResolvedValue({ items: [], canManage: true });
    const vm = renderHook(() =>
      useWorkspaceChecklistsViewModel({ workspaceId: 'ws-1', enabled: true }),
    );
    await flush();
    act(() => vm().setShowArchived(true));
    expect(vm().status).toBe('loading');
    await flush();
    expect(repo.listForWorkspace).toHaveBeenLastCalledWith('ws-1', {
      includeArchived: true,
    });
    expect(vm().status).toBe('ready');
  });
});
