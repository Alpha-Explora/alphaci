export interface WorkspaceDataCleanupPort {
  purgeWorkspace(workspaceId: string): Promise<{ removed: number }>;
}

export const WORKSPACE_DATA_CLEANUP = Symbol('WorkspaceDataCleanupPort');
export const WORKSPACE_RUNTIME_DATA_CLEANUP = Symbol(
  'WorkspaceRuntimeDataCleanupPort',
);
