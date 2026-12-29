import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import {
  CAPABILITY_OPTIONS,
  type CapabilityOptionsPort,
} from '#kernel/composition/capability-options.port.js';
import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import type { DeliveryProjectDataCleanupPort } from '#kernel/ports/delivery-project-data-cleanup.port';
import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import {
  canManageTestCases,
  canSetProgress,
} from '../../domain/qa-run-access.rules';
import {
  QA_UNIQUE_VIOLATION,
  QaChecklistBatchInsertError,
  QaChecklistsRepository,
  type QaChecklistItemRow,
  type QaChecklistRow,
} from '../../infrastructure/qa-checklists.repository';
import {
  QaProjectRunsRepository,
  tallyVerificationByRequirement,
} from '../../infrastructure/qa-project-runs.repository';
import { QaRequirementsRepository } from '../../infrastructure/qa-requirements.repository';
import { ProjectBoardRepository } from '../../infrastructure/project-board.repository';
import { ProjectTodosRepository } from '../../infrastructure/project-todos.repository';
import {
  QaTestCasesRepository,
  toTestCategories,
} from '../../infrastructure/qa-test-cases.repository';
import type { QaVerificationStatusCounts } from '../qa-runs/qa-runs.contracts';
import { NewStories } from './new-stories';
import { ProjectIterationsService } from './project-iterations.service';
import { QaAccessService } from './qa-access.service';
import { QaProjectContextService } from './qa-project-context.service';
import { buildProjectOverview } from './qa-overview.assembly';
import { REQUIREMENT_EVENTS, requirementEvent } from './requirement-events';
import { toRequirementItem } from './requirement-item.assembly';
import { testCaseAuthorsOf } from './test-case-authors';
import type { QaChecklistItemInput } from './qa-checklists.contracts';
import type { CreateRequirementDto } from './dto/create-requirement.dto';
import type { CreateRequirementsBatchDto } from './dto/create-requirements-batch.dto';
import type { ReorderRequirementItemsDto } from './dto/reorder-requirement-items.dto';
import type { RequirementItemDto } from './dto/requirement-item.dto';
import type { UpdateRequirementDto } from './dto/update-requirement.dto';
import {
  requirementBatchDuplicateName,
  requirementBatchInvalid,
  requirementArchived,
  requirementKindInvalid,
  requirementManageForbidden,
  requirementNameTaken,
  requirementOrderMismatch,
  requirementStale,
} from './qa-errors';
import {
  QA_REQUIREMENT_BATCH_MAX,
  QA_REQUIREMENT_KINDS,
  QA_REQUIREMENT_MAX_ITEMS,
  type QaProgress,
  type QaProgressCounts,
  type QaRequirementKind,
  type Requirement,
  type RequirementActorContext,
  type RequirementItem,
  type RequirementListResult,
  type RequirementSummary,
  type RequirementsOverview,
  type TestCaseCategory,
} from './qa-requirements.contracts';

type AuditEventSink = Pick<AuditEventPublisher, 'recordBestEffort'>;

@Injectable()
export class QaRequirementsService implements DeliveryProjectDataCleanupPort {
  private readonly logger = new Logger(QaRequirementsService.name);

  constructor(
    private readonly checklists: QaChecklistsRepository,
    private readonly requirements: QaRequirementsRepository,
    private readonly projectRuns: QaProjectRunsRepository,
    private readonly access: QaAccessService,
    private readonly projectContext: QaProjectContextService,
    private readonly iterations: ProjectIterationsService,
    private readonly testCases: QaTestCasesRepository,
    @Inject(AuditEventPublisher)
    private readonly auditEventsService: AuditEventSink,
    private readonly todos: ProjectTodosRepository,
    @Inject(CAPABILITY_OPTIONS)
    private readonly capabilityOptions: CapabilityOptionsPort,
    private readonly board: ProjectBoardRepository,
    private readonly newStories: NewStories,
  ) {}

  async purgeDeliveryProject(
    deliveryProjectId: string,
  ): Promise<{ removed: number }> {
    const requirements =
      await this.checklists.deleteByDeliveryProject(deliveryProjectId);
    const todos = await this.todos.deleteByDeliveryProject(deliveryProjectId);
    await this.board.deleteByDeliveryProject(deliveryProjectId);
    return { removed: requirements + todos };
  }

  async listForProject(
    deliveryProjectId: string,
    userId: string,
    options: { kind: string | undefined; includeArchived: boolean },
  ): Promise<RequirementListResult> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      userId,
    );
    const kind =
      options.kind === undefined || options.kind === ''
        ? undefined
        : this.parseKind(options.kind);

    const iteration =
      await this.iterations.ensureActiveIteration(deliveryProjectId);
    const [role, rows] = await Promise.all([
      this.access.findAppRole(userId),
      this.checklists.listByIteration(iteration.id, {
        ...(kind ? { kind } : {}),
        includeArchived: options.includeArchived,
      }),
    ]);
    const requirements = await this.assembleMany(rows, role);
    return {
      deliveryProject: {
        id: project.deliveryProjectId,
        name: project.name,
        groupId: project.groupId,
      },
      requirements,
      permissions: {
        canManage: await this.access.canManage(userId),
        canSetProgress: canSetProgress(role),
        canManageTestCases: canManageTestCases(
          role,
          testCaseAuthorsOf(this.capabilityOptions),
        ),
      },
    };
  }

  async getById(id: string, userId: string): Promise<Requirement> {
    const row = await this.requireRequirement(id, userId);
    const role = await this.access.findAppRole(userId);
    return this.assembleOne(row, role);
  }

  async overview(
    workspaceId: string,
    userId: string,
    includeArchived: boolean,
  ): Promise<RequirementsOverview> {
    if (!(await this.access.canAccessWorkspace(userId, workspaceId))) {
      throw new NotFoundException('Workspace not found');
    }
    const [workspaceProjects, canManage] = await Promise.all([
      this.projectContext.listGroupProjects(workspaceId),
      this.access.canManage(userId),
    ]);
    const facts = await this.projectContext.listOverviewFacts(
      workspaceProjects.map(({ id }) => id),
      userId,
    );
    const projects = canManage
      ? workspaceProjects
      : workspaceProjects.filter(({ id }) =>
          Boolean(facts.get(id)?.viewerKind),
        );
    const projectIds = projects.map((project) => project.id);
    const iterationByProject =
      await this.iterations.ensureForProjects(projectIds);
    const iterationIds = [...iterationByProject.values()].map(
      (iteration) => iteration.id,
    );

    const [rows, latestRuns] = await Promise.all([
      this.requirements.listByWorkspace(
        workspaceId,
        includeArchived,
        iterationIds,
      ),
      this.projectRuns.findLatestRunHeadlines(iterationIds),
    ]);
    const [itemsByRequirement, itemFactsByRun] = await Promise.all([
      this.checklists.listItemsByChecklistIds(rows.map((row) => row.id)),
      this.projectRuns.listItemFactsByRunIds(
        [...latestRuns.values()].map((run) => run.runId),
      ),
    ]);

    const summarize = (
      row: QaChecklistRow,
      verification: QaVerificationStatusCounts | null,
      latestRunStatus: 'open' | 'signed_off' | null,
    ): RequirementSummary => {
      const items = itemsByRequirement.get(row.id) ?? [];
      return {
        id: row.id,
        kind: row.kind,
        name: row.name,
        itemCount: items.length,
        progressCounts: this.countProgress(items),
        verification,
        latestRunStatus,
        archivedAt: row.archived_at,
      };
    };

    const groups = projects.map((project) => {
      const run = latestRuns.get(project.id);
      const runItems = run ? (itemFactsByRun.get(run.runId) ?? []) : [];
      const verification = run
        ? tallyVerificationByRequirement(runItems)
        : null;
      const projectRows = rows.filter(
        (row) => row.delivery_project_id === project.id,
      );
      return {
        deliveryProject: { id: project.id, name: project.name },
        requirements: projectRows.map((row) =>
          summarize(
            row,
            run ? (verification?.get(row.id) ?? zeroCounts()) : null,
            run ? run.status : null,
          ),
        ),
        ...buildProjectOverview({
          run,
          runItems,
          items: projectRows
            .filter((row) => row.archived_at === null)
            .flatMap((row) => itemsByRequirement.get(row.id) ?? []),
          facts: facts.get(project.id),
          iteration: iterationByProject.get(project.id),
        }),
      };
    });

    return {
      groups,
      permissions: { canManage },
    };
  }

  async create(
    deliveryProjectId: string,
    actor: RequirementActorContext,
    dto: CreateRequirementDto,
  ): Promise<Requirement> {
    const { userId } = actor;
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      userId,
    );
    await this.assertManage(userId);
    const iteration =
      await this.iterations.ensureActiveIteration(deliveryProjectId);
    this.iterations.assertWritable(iteration);

    const kind = this.parseKind(dto.kind);
    const name = this.requireNonBlank(dto.name, 'name');
    const items = dto.items ?? [];
    this.assertItemCount(items.length);

    const scope = { iterationId: iteration.id, kind };
    if (
      await this.checklists.hasActiveNameConflict(
        project.groupId,
        name,
        undefined,
        scope,
      )
    ) {
      throw requirementNameTaken(name);
    }

    const stories = await this.newStories.prepare(
      { workspaceId: project.groupId, deliveryProjectId },
      items,
    );

    try {
      const { checklist, items: itemRows } =
        await this.checklists.createWithItems({
          workspaceId: project.groupId,
          name,
          description: dto.description ?? null,
          createdBy: userId,
          kind,
          deliveryProjectId,
          iterationId: iteration.id,
          items: stories,
        });
      await this.recordEvent(REQUIREMENT_EVENTS.created, checklist, userId, {
        name,
        kind,
        itemCount: itemRows.length,
      });
      if (itemRows.length > 0) {
        await this.addToOpenRuns(iteration.id);
      }
      await this.newStories.announce(checklist, stories, itemRows, actor);
      const role = await this.access.findAppRole(userId);
      return this.toRequirement(checklist, itemRows, role);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw requirementNameTaken(name);
      }
      throw error;
    }
  }

  async createBatch(
    deliveryProjectId: string,
    actor: RequirementActorContext,
    dto: CreateRequirementsBatchDto,
  ): Promise<{ requirements: Requirement[] }> {
    const { userId } = actor;
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      userId,
    );
    await this.assertManage(userId);
    const iteration =
      await this.iterations.ensureActiveIteration(deliveryProjectId);
    this.iterations.assertWritable(iteration);

    const kind = this.parseKind(dto.kind);
    const drafts = dto.requirements;
    if (drafts.length < 1 || drafts.length > QA_REQUIREMENT_BATCH_MAX) {
      throw requirementBatchInvalid(QA_REQUIREMENT_BATCH_MAX);
    }

    const prepared: Array<{
      name: string;
      description: string | null;
      items: QaChecklistItemInput[];
    }> = [];
    for (const draft of drafts) {
      const items = draft.items ?? [];
      this.assertItemCount(items.length);
      prepared.push({
        name: this.requireNonBlank(draft.name, 'name'),
        description: draft.description ?? null,
        items: await this.newStories.prepare(
          { workspaceId: project.groupId, deliveryProjectId },
          items,
        ),
      });
    }

    const seen = new Set<string>();
    for (const [index, entry] of prepared.entries()) {
      const key = entry.name.toLowerCase();
      if (seen.has(key)) {
        throw requirementBatchDuplicateName(entry.name, index);
      }
      seen.add(key);
    }

    const scope = { iterationId: iteration.id, kind };
    for (const [index, entry] of prepared.entries()) {
      if (
        await this.checklists.hasActiveNameConflict(
          project.groupId,
          entry.name,
          undefined,
          scope,
        )
      ) {
        throw requirementNameTaken(entry.name, index);
      }
    }

    let created: Awaited<
      ReturnType<QaChecklistsRepository['createManyWithItems']>
    >;
    try {
      created = await this.checklists.createManyWithItems(
        prepared.map((entry) => ({
          workspaceId: project.groupId,
          name: entry.name,
          description: entry.description,
          createdBy: userId,
          kind,
          deliveryProjectId,
          iterationId: iteration.id,
          items: entry.items,
        })),
      );
    } catch (error) {
      if (error instanceof QaChecklistBatchInsertError) {
        throw requirementNameTaken(
          prepared[error.index]?.name ?? '',
          error.index,
        );
      }
      throw error;
    }

    for (const { checklist, items } of created) {
      await this.recordEvent(REQUIREMENT_EVENTS.created, checklist, userId, {
        name: checklist.name,
        kind,
        itemCount: items.length,
        batch: true,
      });
    }
    if (created.some(({ items }) => items.length > 0)) {
      await this.addToOpenRuns(iteration.id);
    }
    for (const [index, { checklist, items }] of created.entries()) {
      await this.newStories.announce(
        checklist,
        prepared[index]?.items ?? [],
        items,
        actor,
      );
    }
    const role = await this.access.findAppRole(userId);
    return {
      requirements: created.map(({ checklist, items }) =>
        this.toRequirement(checklist, items, role),
      ),
    };
  }

  async update(
    id: string,
    userId: string,
    dto: UpdateRequirementDto,
  ): Promise<Requirement> {
    const row = await this.requireRequirement(id, userId);
    await this.assertManage(userId);
    await this.iterations.assertRowWritable(row);
    this.assertNotArchived(row);
    if (row.version !== dto.expectedVersion) {
      throw requirementStale(dto.expectedVersion, row.version);
    }

    const name =
      dto.name === undefined
        ? undefined
        : this.requireNonBlank(dto.name, 'name');
    if (
      name !== undefined &&
      (await this.checklists.hasActiveNameConflict(
        row.workspace_id,
        name,
        row.id,
        { iterationId: row.iteration_id, kind: row.kind },
      ))
    ) {
      throw requirementNameTaken(name);
    }

    let updated: QaChecklistRow | null;
    try {
      updated = await this.checklists.updateMeta(
        id,
        dto.expectedVersion,
        {
          ...(name !== undefined ? { name } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description }
            : {}),
        },
        userId,
      );
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw requirementNameTaken(name ?? row.name);
      }
      throw error;
    }
    if (!updated) {
      const current = await this.checklists.findById(id);
      if (current?.archived_at) {
        throw requirementArchived();
      }
      throw requirementStale(dto.expectedVersion, current?.version ?? 0);
    }

    await this.recordEvent(REQUIREMENT_EVENTS.updated, updated, userId, {
      fields: [
        ...(name !== undefined ? ['name'] : []),
        ...(dto.description !== undefined ? ['description'] : []),
      ],
    });
    return this.assembleOne(updated, await this.access.findAppRole(userId));
  }

  async archive(id: string, userId: string): Promise<Requirement> {
    const row = await this.requireRequirement(id, userId);
    await this.assertManage(userId);
    await this.iterations.assertRowWritable(row);

    const wasArchived = row.archived_at !== null;
    const archived = await this.checklists.archive(id, userId);
    if (!archived) {
      throw new NotFoundException('Requirement not found');
    }
    if (!wasArchived) {
      await this.recordEvent(REQUIREMENT_EVENTS.archived, archived, userId, {});
    }
    return this.assembleOne(archived, await this.access.findAppRole(userId));
  }

  async addItem(
    id: string,
    actor: RequirementActorContext,
    dto: RequirementItemDto,
  ): Promise<RequirementItem> {
    const { userId } = actor;
    const row = await this.requireRequirement(id, userId);
    await this.assertManage(userId);
    await this.iterations.assertRowWritable(row);
    this.assertNotArchived(row);

    const existing = await this.checklists.listItemsByChecklistIds([id]);
    this.assertItemCount((existing.get(id)?.length ?? 0) + 1);

    const [story] = await this.newStories.prepare(
      {
        workspaceId: row.workspace_id,
        deliveryProjectId: row.delivery_project_id ?? '',
      },
      [dto],
    );
    if (!story) throw new Error('One story in must be one story out');
    const item = await this.requirements.appendItem(id, story);
    await this.recordEvent(REQUIREMENT_EVENTS.updated, row, userId, {
      fields: ['items'],
      itemId: item.id,
      change: 'added',
    });
    if (row.iteration_id) {
      await this.addToOpenRuns(row.iteration_id);
    }
    await this.newStories.announce(row, [story], [item], actor);
    return this.toItem(item, await this.access.findAppRole(userId), row);
  }

  private async addToOpenRuns(iterationId: string): Promise<void> {
    try {
      await this.projectRuns.appendMissingItemsToOpenRuns(iterationId);
    } catch (error) {
      this.logger.warn(
        `Requirement items of Iteration ${iterationId} were saved but adding them to its open QA runs failed: ${String(error)}`,
      );
    }
  }

  async deleteItem(id: string, itemId: string, userId: string): Promise<void> {
    const row = await this.requireRequirement(id, userId);
    await this.assertManage(userId);
    await this.iterations.assertRowWritable(row);
    this.assertNotArchived(row);

    const item = await this.requirements.findItem(id, itemId);
    const result = await this.requirements.deleteItem(id, itemId);
    if (result === 'missing') {
      throw new NotFoundException('Requirement item not found');
    }
    if (result === 'in_open_run') {
      throw new ConflictException({
        code: 'REQUIREMENT_ITEM_IN_OPEN_RUN',
        message: 'This item belongs to an open QA run and cannot be deleted.',
      });
    }
    await this.recordEvent(REQUIREMENT_EVENTS.updated, row, userId, {
      fields: ['items'],
      itemId,
      ...(item ? { itemTitle: item.title } : {}),
      change: 'deleted',
    });
  }

  async reorderItems(
    id: string,
    userId: string,
    dto: ReorderRequirementItemsDto,
  ): Promise<Requirement> {
    const row = await this.requireRequirement(id, userId);
    await this.assertManage(userId);
    await this.iterations.assertRowWritable(row);
    this.assertNotArchived(row);

    if (!(await this.requirements.reorderItems(id, dto.itemIds))) {
      throw requirementOrderMismatch();
    }
    await this.recordEvent(REQUIREMENT_EVENTS.updated, row, userId, {
      fields: ['order'],
    });
    const refreshed = (await this.checklists.findById(id)) ?? row;
    return this.assembleOne(refreshed, await this.access.findAppRole(userId));
  }

  private async requireRequirement(
    id: string,
    userId: string,
  ): Promise<QaChecklistRow> {
    const row = await this.checklists.findById(id);
    if (
      !row ||
      !(await this.access.canAccessProject(
        userId,
        row.workspace_id,
        row.delivery_project_id,
      ))
    ) {
      throw new NotFoundException('Requirement not found');
    }
    return row;
  }

  private async requireItem(
    checklistId: string,
    itemId: string,
  ): Promise<QaChecklistItemRow> {
    const item = await this.requirements.findItem(checklistId, itemId);
    if (!item) {
      throw new NotFoundException('Requirement item not found');
    }
    return item;
  }

  private async assertManage(userId: string): Promise<void> {
    if (!(await this.access.canManage(userId))) {
      throw requirementManageForbidden();
    }
  }

  private assertNotArchived(row: QaChecklistRow): void {
    if (row.archived_at) {
      throw requirementArchived();
    }
  }

  private assertItemCount(count: number): void {
    if (count > QA_REQUIREMENT_MAX_ITEMS) {
      throw new BadRequestException(
        `A requirement may have at most ${QA_REQUIREMENT_MAX_ITEMS} items.`,
      );
    }
  }

  private parseKind(raw: string): QaRequirementKind {
    if (!(QA_REQUIREMENT_KINDS as readonly string[]).includes(raw)) {
      throw requirementKindInvalid();
    }
    return raw as QaRequirementKind;
  }

  private requireNonBlank(value: string, field: string): string {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      throw new BadRequestException(`${field} must not be blank`);
    }
    return trimmed;
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === QA_UNIQUE_VIOLATION
    );
  }

  private countProgress(items: QaChecklistItemRow[]): QaProgressCounts {
    const counts: QaProgressCounts = { todo: 0, in_progress: 0, done: 0 };
    for (const item of items) {
      counts[item.progress] += 1;
    }
    return counts;
  }

  private async assembleOne(
    row: QaChecklistRow,
    role: PlatformAppRole,
  ): Promise<Requirement> {
    const items = await this.checklists.listItemsByChecklistIds([row.id]);
    const rowItems = items.get(row.id) ?? [];
    return this.toRequirement(
      row,
      rowItems,
      role,
      await this.testCategoriesFor(rowItems.map((item) => item.id)),
    );
  }

  private async assembleMany(
    rows: QaChecklistRow[],
    role: PlatformAppRole,
  ): Promise<Requirement[]> {
    if (rows.length === 0) {
      return [];
    }
    const items = await this.checklists.listItemsByChecklistIds(
      rows.map((row) => row.id),
    );
    const testCategories = await this.testCategoriesFor(
      [...items.values()].flat().map((item) => item.id),
    );
    return rows.map((row) =>
      this.toRequirement(row, items.get(row.id) ?? [], role, testCategories),
    );
  }

  async testCategoriesFor(
    itemIds: readonly string[],
  ): Promise<Map<string, TestCaseCategory[]>> {
    const definitions = await this.testCases.listByItemIds(itemIds);
    return new Map(
      [...definitions].map(([itemId, list]) => [
        itemId,
        toTestCategories(list),
      ]),
    );
  }

  toRequirement(
    row: QaChecklistRow,
    items: QaChecklistItemRow[],
    role: PlatformAppRole,
    testCategories: ReadonlyMap<string, TestCaseCategory[]> = new Map(),
  ): Requirement {
    return {
      id: row.id,
      kind: row.kind,
      deliveryProjectId: row.delivery_project_id,
      workspaceId: row.workspace_id,
      name: row.name,
      description: row.description,
      version: row.version,
      archivedAt: row.archived_at,
      createdBy: row.created_by,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      legacyChecklistId: row.legacy_checklist_id,
      items: items.map((item) =>
        this.toItem(item, role, row, testCategories.get(item.id)),
      ),
      progressCounts: this.countProgress(items),
    };
  }

  toItem(
    item: QaChecklistItemRow,
    role: PlatformAppRole,
    requirement: Pick<QaChecklistRow, 'archived_at'>,
    testCategories: TestCaseCategory[] = [],
  ): RequirementItem {
    return toRequirementItem(item, role, requirement, testCategories);
  }

  private async recordEvent(
    eventCode: string,
    row: QaChecklistRow,
    actorUserId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.auditEventsService.recordBestEffort(
      requirementEvent(eventCode, row, actorUserId, metadata),
    );
  }
}

function zeroCounts(): QaVerificationStatusCounts {
  return {
    pending: 0,
    passed: 0,
    failed: 0,
    blocked: 0,
  };
}

export type { QaProgress };
