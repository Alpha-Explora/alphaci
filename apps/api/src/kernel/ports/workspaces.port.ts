import type {
  WorkspaceRole,
  WorkspacesMeResponse,
} from '@alphaci/api-contracts';

export type { WorkspaceRole, WorkspaceSummary } from '@alphaci/api-contracts';

export interface WorkspaceMembership {
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
}

export interface WorkspacesPort {
  getMyWorkspaces(userId: string): Promise<WorkspacesMeResponse>;
}

export interface WorkspaceAccessPort {
  assertProjectRole(
    projectId: string,
    userId: string,
    allowedRoles: WorkspaceRole[],
  ): Promise<WorkspaceMembership | null>;
  assertWorkspaceRole(
    workspaceId: string,
    userId: string,
    allowedRoles: WorkspaceRole[],
  ): Promise<WorkspaceMembership>;
}

export const WORKSPACES_PORT = Symbol('WorkspacesPort');
export const WORKSPACE_ACCESS_PORT = Symbol('WorkspaceAccessPort');
