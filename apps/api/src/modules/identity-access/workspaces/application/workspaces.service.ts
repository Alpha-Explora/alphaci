import { Injectable } from '@nestjs/common';
import type { WorkspacesMeResponse } from '@alphaci/api-contracts';

import type { WorkspacesPort } from '#kernel/ports/workspaces.port';
import { WorkspaceAccessService } from './workspace-access.service';
import {
  WorkspacesRepository,
  type WorkspaceMemberSummary,
} from '../infrastructure/workspaces.repository';

export type { WorkspacesMeResponse } from '@alphaci/api-contracts';

@Injectable()
export class WorkspacesService implements WorkspacesPort {
  constructor(
    private readonly repository: WorkspacesRepository,
    private readonly workspaceAccessService: WorkspaceAccessService,
  ) {}

  async getMyWorkspaces(userId: string): Promise<WorkspacesMeResponse> {
    return { enabled: true, items: await this.repository.listForUser(userId) };
  }
  async listMembers(
    workspaceId: string,
    userId: string,
  ): Promise<WorkspaceMemberSummary[]> {
    await this.workspaceAccessService.assertWorkspaceRole(workspaceId, userId, [
      'admin',
      'delegated_lead',
      'member',
      'viewer',
    ]);
    return this.repository.listMembers(workspaceId);
  }
}
