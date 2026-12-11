'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { WorkspaceSummary, WorkspaceList } from '../model/workspace-types';

interface WorkspaceSelectionContextValue {
  selectedWorkspaceId: string | null;
  selectedWorkspace: WorkspaceSummary | null;
  workspaces: WorkspaceList | null;
  otherWorkspaces: WorkspaceSummary[];
  setSelectedWorkspaceId: (workspaceId: string | null) => void;
  setWorkspaces: (
    workspaces: WorkspaceList | null,
    otherWorkspaces?: WorkspaceSummary[],
  ) => void;
  refreshWorkspaces: () => void;
  registerWorkspaceRefresh: (refresh: () => void) => void;
}

const STORAGE_KEY = 'flowci.workspaceId';
const NO_OTHERS: WorkspaceSummary[] = [];

const WorkspaceSelectionContext = createContext<WorkspaceSelectionContextValue>(
  {
    selectedWorkspaceId: null,
    selectedWorkspace: null,
    workspaces: null,
    otherWorkspaces: NO_OTHERS,
    setSelectedWorkspaceId: () => undefined,
    setWorkspaces: () => undefined,
    refreshWorkspaces: () => undefined,
    registerWorkspaceRefresh: () => undefined,
  },
);

export function WorkspaceProvider({
  children,
  initialWorkspaceId = null,
}: {
  children: ReactNode;
  initialWorkspaceId?: string | null;
}) {
  const [selectedWorkspaceId, setSelectedWorkspaceIdState] = useState<
    string | null
  >(() => {
    if (typeof window === 'undefined') return initialWorkspaceId;
    return initialWorkspaceId ?? window.localStorage.getItem(STORAGE_KEY);
  });
  const [workspaces, setWorkspacesState] = useState<WorkspaceList | null>(null);
  const [otherWorkspaces, setOtherWorkspaces] =
    useState<WorkspaceSummary[]>(NO_OTHERS);
  const othersRef = useRef<WorkspaceSummary[]>(NO_OTHERS);
  const refreshRef = useRef<() => void>(() => undefined);

  const registerWorkspaceRefresh = useCallback((refresh: () => void) => {
    refreshRef.current = refresh;
  }, []);

  const refreshWorkspaces = useCallback(() => {
    refreshRef.current();
  }, []);

  const setSelectedWorkspaceId = useCallback((workspaceId: string | null) => {
    setSelectedWorkspaceIdState(workspaceId);
    if (workspaceId) {
      window.localStorage.setItem(STORAGE_KEY, workspaceId);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const setWorkspaces = useCallback(
    (nextWorkspaces: WorkspaceList | null, nextOthers?: WorkspaceSummary[]) => {
      const others = nextOthers ?? othersRef.current;
      othersRef.current = others;
      setWorkspacesState(nextWorkspaces);
      setOtherWorkspaces(others);
      const selectable = [...(nextWorkspaces?.items ?? []), ...others];
      if (selectable.length === 0) {
        setSelectedWorkspaceId(null);
        return;
      }

      setSelectedWorkspaceIdState((current) => {
        const exists = current
          ? selectable.some((workspace) => workspace.id === current)
          : false;
        const nextId = exists ? current : (selectable[0]?.id ?? null);
        if (nextId) {
          window.localStorage.setItem(STORAGE_KEY, nextId);
        }
        return nextId;
      });
    },
    [setSelectedWorkspaceId],
  );

  const selectedWorkspace = useMemo(() => {
    const selectable = [...(workspaces?.items ?? []), ...otherWorkspaces];
    if (selectedWorkspaceId) {
      return (
        selectable.find((workspace) => workspace.id === selectedWorkspaceId) ??
        null
      );
    }
    return selectable[0] ?? null;
  }, [otherWorkspaces, selectedWorkspaceId, workspaces]);

  const value = useMemo(
    () => ({
      selectedWorkspaceId: selectedWorkspace?.id ?? selectedWorkspaceId,
      selectedWorkspace,
      workspaces,
      otherWorkspaces,
      setSelectedWorkspaceId,
      setWorkspaces,
      refreshWorkspaces,
      registerWorkspaceRefresh,
    }),
    [
      otherWorkspaces,
      selectedWorkspace,
      selectedWorkspaceId,
      setSelectedWorkspaceId,
      setWorkspaces,
      refreshWorkspaces,
      registerWorkspaceRefresh,
      workspaces,
    ],
  );

  return (
    <WorkspaceSelectionContext.Provider value={value}>
      {children}
    </WorkspaceSelectionContext.Provider>
  );
}

export function useWorkspaceSelection() {
  return useContext(WorkspaceSelectionContext);
}
