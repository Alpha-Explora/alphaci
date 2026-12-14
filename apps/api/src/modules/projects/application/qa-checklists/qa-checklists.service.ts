import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { WorkspaceDataCleanupPort } from '#kernel/ports/workspace-data-cleanup.port';

import { notFound } from '#kernel/http/coded-errors';
import {
  PROJECT_LINK_PORT,
  type ProjectLinkPort,
} from '#kernel/ports/project-link.port';
import {
  QaChecklistsRepository,
  type QaChecklistItemRow,
  type QaChecklistRow,
} from '../../infrastructure/qa-checklists.repository';
import { ProjectIterationsService } from './project-iterations.service';
import { QaAccessService } from './qa-access.service';
import type { QaChecklist } from './qa-checklists.contracts';

export interface QaChecklistListResult {
  items: QaChecklist[];
  canManage: boolean;
}

@Injectable()
export class QaChecklistsService implements WorkspaceDataCleanupPort {
  constructor(
    private readonly repository: QaChecklistsRepository,
    private readonly access: QaAccessService,
    @Inject(PROJECT_LINK_PORT)
    private readonly projectLink: ProjectLinkPort,
    private readonly iterations: ProjectIterationsService,
  ) {}

  async purgeWorkspace(workspaceId: string): Promise<{ removed: number }> {
    return { removed: await this.repository.deleteByWorkspace(workspaceId) };
  }

  async listForWorkspace(
    workspaceId: string,
    userId: string,
    includeArchived: boolean,
  ): Promise<QaChecklistListResult> {
    if (!(await this.access.canAccessWorkspace(userId, workspaceId))) {
      throw new NotFoundException('Checklist not found');
    }
    const canManage = await this.access.canManage(userId);
    const rows = await this.repository.listByWorkspace(
      workspaceId,
      includeArchived,
    );
    const projectIds = [
      ...new Set(
        rows.flatMap((row) =>
          row.delivery_project_id ? [row.delivery_project_id] : [],
        ),
      ),
    ];
    const memberships =
      canManage || !projectIds.length
        ? null
        : await this.access.listMemberProjectIds(userId, projectIds);
    const visible = memberships
      ? rows.filter(
          (row) =>
            !row.delivery_project_id ||
            memberships.has(row.delivery_project_id),
        )
      : rows;
    return { items: await this.assembleMany(visible), canManage };
  }

  async getById(id: string, userId: string): Promise<QaChecklist> {
    const checklist = await this.repository.findById(id);
    if (
      !checklist ||
      !(await this.access.canAccessProject(
        userId,
        checklist.workspace_id,
        checklist.delivery_project_id,
      ))
    ) {
      throw notFound('QA_CHECKLIST_NOT_FOUND', 'Checklist not found');
    }
    const items = await this.repository.listItemsByChecklistIds([checklist.id]);
    return this.toChecklist(checklist, items.get(checklist.id) ?? []);
  }

  async listForProject(
    projectId: string,
    userId: string,
  ): Promise<QaChecklistListResult> {
    const project = await this.access.findVisibleProjectWorkspace(
      projectId,
      userId,
    );
    if (!project) {
      throw notFound('QA_PROJECT_NOT_FOUND', 'Project not found');
    }

    const canManage = project.workspaceId
      ? (await this.access.canAccessWorkspace(userId, project.workspaceId)) &&
        (await this.access.canManage(userId))
      : false;

    const folder = await this.projectLink.getProjectFolder(projectId);
    if (!folder) return { items: [], canManage };
    if (
      !(await this.access.canAccessProject(
        userId,
        folder.groupId,
        folder.deliveryProjectId,
      ))
    ) {
      throw notFound('QA_PROJECT_NOT_FOUND', 'Project not found');
    }
    const iteration = await this.iterations.ensureActiveIteration(
      folder.deliveryProjectId,
    );
    const rows = await this.repository.listByIteration(iteration.id, {
      includeArchived: false,
    });
    return { items: await this.assembleMany(rows), canManage };
  }

  private async assembleMany(rows: QaChecklistRow[]): Promise<QaChecklist[]> {
    if (rows.length === 0) {
      return [];
    }
    const itemsByChecklist = await this.repository.listItemsByChecklistIds(
      rows.map((row) => row.id),
    );
    return rows.map((row) =>
      this.toChecklist(row, itemsByChecklist.get(row.id) ?? []),
    );
  }

  private toChecklist(
    row: QaChecklistRow,
    items: QaChecklistItemRow[],
  ): QaChecklist {
    return {
      id: row.id,
      workspaceId: row.workspace_id,
      name: row.name,
      description: row.description,
      version: row.version,
      archivedAt: row.archived_at,
      createdBy: row.created_by,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      items: items.map((item) => ({
        id: item.id,
        position: item.position,
        title: item.title,
        description: item.description,
        targetPersona: item.target_persona,
        verificationType: item.verification_type,
        testIdentifier: item.test_identifier,
        acceptanceCriteria: item.acceptance_criteria,
        progress: item.progress,
      })),
      kind: row.kind,
      deliveryProjectId: row.delivery_project_id,
      legacyChecklistId: row.legacy_checklist_id,
    };
  }
}
