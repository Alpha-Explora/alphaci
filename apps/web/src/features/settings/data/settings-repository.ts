import { deleteAccount } from '@/features/auth/session/data';
import {
  getMyWorkspaces,
  getWorkspaceMembers,
} from '@/features/workspace/data';
import type { WorkspaceMemberSummary } from '@/shared/api/contracts';

import type { WorkspacesMeResponse } from '../model/settings-types';

export const settingsRepository = {
  workspaces(): Promise<WorkspacesMeResponse> {
    return getMyWorkspaces();
  },

  workspaceMembers(workspaceId: string): Promise<WorkspaceMemberSummary[]> {
    return getWorkspaceMembers(workspaceId);
  },

  deleteAccount(): Promise<void> {
    return deleteAccount().then(() => undefined);
  },
};
