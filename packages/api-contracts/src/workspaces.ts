/**
 * The caller's workspaces (the product's "Teams") and their members.
 *
 * GET /workspaces/me returns WorkspacesMeResponse. GET
 * /workspaces/:workspaceId/members returns WorkspaceMemberSummary[]. When the
 * `identity.workspaces` capability is off the routes answer 404, so `enabled`
 * is always `true` on a response.
 */

import type { GroupRole } from './groups.js';

/** The caller's tier in a workspace: the same column a group's `role` reads. */
export type WorkspaceRole = GroupRole;

/**
 * Every workspace is a team. The column is still selected and sent, and the
 * database CHECK permits nothing else since personal workspaces were removed.
 */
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
