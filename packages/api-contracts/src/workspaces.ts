import type { GroupRole } from './groups.js';

export type WorkspaceRole = GroupRole;

export type WorkspaceKind = 'team';

export interface WorkspaceSummary {
  id: string;
  name: string;
  kind: WorkspaceKind;
  role: WorkspaceRole;
}

export interface WorkspacesMeResponse {
  enabled: true;
  items: WorkspaceSummary[];
}

export interface WorkspaceMemberSummary {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  login: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  createdAt: string;
}
