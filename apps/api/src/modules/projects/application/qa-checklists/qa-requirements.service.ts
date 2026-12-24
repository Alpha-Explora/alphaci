import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { badRequest, notFound } from '#kernel/http/coded-errors';

import {
  CAPABILITY_OPTIONS,
  type CapabilityOptionsPort,
} from '#kernel/composition/capability-options.port.js';
import {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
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
import { QaRunsRepository } from '../../infrastructure/qa-runs.repository';
import {
  QaTestCasesRepository,
  toTestCategories,
} from '../../infrastructure/qa-test-cases.repository';
import type { QaVerificationStatusCounts } from '../qa-runs/qa-runs.contracts';
import { ProjectIterationsService } from './project-iterations.service';
import { QaAccessService } from './qa-access.service';
import { QaProjectContextService } from './qa-project-context.service';
import { buildProjectOverview } from './qa-overview.assembly';
import { testCaseAuthorsOf } from './test-case-authors';
import type { CreateRequirementDto } from './dto/create-requirement.dto';
import type { CreateRequirementsBatchDto } from './dto/create-requirements-batch.dto';
import type { ReorderRequirementItemsDto } from './dto/reorder-requirement-items.dto';
import type { RequirementItemDto } from './dto/requirement-item.dto';
import type { SetProgressDto } from './dto/set-progress.dto';
import type { UpdateRequirementDto } from './dto/update-requirement.dto';
import type { UpdateRequirementItemDto } from './dto/update-requirement-item.dto';
import type { SetItemScheduleDto } from './dto/set-item-schedule.dto';
import { isDateOnly, toDateOnly } from '../../domain/backlog-schedule.rules';
import {
  progressForbidden,
  requirementBatchDuplicateName,
  requirementBatchInvalid,
  requirementArchived,
  requirementItemStale,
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
  type RequirementItem,
  type RequirementListResult,
  type RequirementProgressResult,
  type RequirementSummary,
  type RequirementsOverview,
  type TestCaseCategory,
} from './qa-requirements.contracts';

type AuditEventSink = Pick<AuditEventPublisher, 'recordBestEffort'>;
type NotificationEventSink = Pick<NotificationEventPublisher, 'record'>;

const REQUIREMENT_EVENTS = {
  created: 'qa.requirement.created',
  updated: 'qa.requirement.updated',
  archived: 'qa.requirement.archived',
  progressChanged: 'qa.requirement.progress_changed',
} as const;

const READY_FOR_QA_EVENT = 'qa.item.retest_requested';
const NOTE_TRUNCATE_LENGTH = 300;

export interface RequirementActorContext {
  userId: string;
  userLogin: string;
}

@Injectable()
export class QaRequirementsService implements DeliveryProjectDataCleanupPort {
  private readonly logger = new Logger(QaRequirementsService.name);

  constructor(
    private readonly checklists: QaChecklistsRepository,
    private readonly requirements: QaRequirementsRepository,
    private readonly projectRuns: QaProjectRunsRepository,
    private readonly runs: QaRunsRepository,
    private readonly access: QaAccessService,
    private readonly projectContext: QaProjectContextService,
    private readonly iterations: ProjectIterationsService,
    private readonly testCases: QaTestCasesRepository,
    @Inject(AuditEventPublisher)
    private readonly auditEventsService: AuditEventSink,
    @Inject(NotificationEventPublisher)
    private readonly notificationEventsService: NotificationEventSink,
    private readonly todos: ProjectTodosRepository,
    @Inject(CAPABILITY_OPTIONS)
    private readonly capabilityOptions: CapabilityOptionsPort,
    private readonly board: ProjectBoardRepository,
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
    userId: string,
    dto: CreateRequirementDto,
  ): Promise<Requirement> {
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
          items: items.map((item) => ({
            title: this.requireNonBlank(item.title, 'title'),
            acceptanceCriteria: item.acceptanceCriteria ?? null,
            targetPersona: 'all' as const,
            verificationType: item.verificationType ?? 'manual',
            testIdentifier: item.testIdentifier ?? null,
          })),
        });
      await this.recordEvent(REQUIREMENT_EVENTS.created, checklist, userId, {
        name,
        kind,
        itemCount: itemRows.length,
      });
      if (itemRows.length > 0) {
        await this.addToOpenRuns(iteration.id);
      }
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
    userId: string,
    dto: CreateRequirementsBatchDto,
  ): Promise<{ requirements: Requirement[] }> {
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

    const prepared = drafts.map((draft) => {
      const items = draft.items ?? [];
      this.assertItemCount(items.length);
      return {
        name: this.requireNonBlank(draft.name, 'name'),
        description: draft.description ?? null,
        items: items.map((item) => ({
          title: this.requireNonBlank(item.title, 'title'),
          acceptanceCriteria: item.acceptanceCriteria ?? null,
          targetPersona: 'all' as const,
          verificationType: item.verificationType ?? 'manual',
          testIdentifier: item.testIdentifier ?? null,
        })),
      };
    });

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
    userId: string,
    dto: RequirementItemDto,
  ): Promise<RequirementItem> {
    const row = await this.requireRequirement(id, userId);
    await this.assertManage(userId);
    await this.iterations.assertRowWritable(row);
    this.assertNotArchived(row);

    const existing = await this.checklists.listItemsByChecklistIds([id]);
    this.assertItemCount((existing.get(id)?.length ?? 0) + 1);

    const item = await this.requirements.appendItem(id, {
      title: this.requireNonBlank(dto.title, 'title'),
      acceptanceCriteria: dto.acceptanceCriteria ?? null,
      verificationType: dto.verificationType ?? 'manual',
      testIdentifier: dto.testIdentifier ?? null,
    });
    await this.recordEvent(REQUIREMENT_EVENTS.updated, row, userId, {
      fields: ['items'],
      itemId: item.id,
      change: 'added',
    });
    if (row.iteration_id) {
      await this.addToOpenRuns(row.iteration_id);
    }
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

  async updateItem(
    id: string,
    itemId: string,
    userId: string,
    dto: UpdateRequirementItemDto,
  ): Promise<RequirementItem> {
    const row = await this.requireRequirement(id, userId);
    await this.assertManage(userId);
    await this.iterations.assertRowWritable(row);
    this.assertNotArchived(row);
    await this.requireItem(id, itemId);

    const updated = await this.requirements.updateItemDefinition(
      id,
      itemId,
      dto.expectedRowVersion,
      {
        ...(dto.title !== undefined
          ? { title: this.requireNonBlank(dto.title, 'title') }
          : {}),
        ...(dto.acceptanceCriteria !== undefined
          ? { acceptanceCriteria: dto.acceptanceCriteria }
          : {}),
        ...(dto.verificationType !== undefined
          ? { verificationType: dto.verificationType }
          : {}),
        ...(dto.testIdentifier !== undefined
          ? { testIdentifier: dto.testIdentifier }
          : {}),
      },
    );
    if (!updated) {
      throw requirementItemStale(dto.expectedRowVersion);
    }
    await this.recordEvent(REQUIREMENT_EVENTS.updated, row, userId, {
      fields: ['items'],
      itemId,
      itemTitle: updated.title,
      change: 'edited',
    });
    return this.toItem(
      updated,
      await this.access.findAppRole(userId),
      row,
      (await this.testCategoriesFor([itemId])).get(itemId),
    );
  }

  async setItemSchedule(
    id: string,
    itemId: string,
    userId: string,
    dto: SetItemScheduleDto,
  ): Promise<RequirementItem> {
    if (dto.dueDate === undefined && dto.priority === undefined) {
      throw badRequest('ITEM_SCHEDULE_EMPTY', 'Send dueDate, priority or both');
    }
    if (typeof dto.dueDate === 'string' && !isDateOnly(dto.dueDate)) {
      throw badRequest(
        'ITEM_SCHEDULE_DATE_INVALID',
        'dueDate must be a real calendar date',
      );
    }
    const row = await this.requireRequirement(id, userId);
    await this.assertManage(userId);
    await this.iterations.assertRowWritable(row);
    this.assertNotArchived(row);
    await this.requireItem(id, itemId);
    const updated = await this.requirements.setItemSchedule(id, itemId, {
      ...(dto.dueDate !== undefined ? { dueDate: dto.dueDate } : {}),
      ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
    });
    if (!updated)
      throw notFound(
        'REQUIREMENT_ITEM_NOT_FOUND',
        'Requirement item not found',
      );
    await this.recordEvent(REQUIREMENT_EVENTS.updated, row, userId, {
      fields: ['items'],
      itemId,
      itemTitle: updated.title,
      change: 'scheduled',
      ...(dto.dueDate !== undefined ? { dueDate: dto.dueDate } : {}),
      ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
    });
    return this.toItem(
      updated,
      await this.access.findAppRole(userId),
      row,
      (await this.testCategoriesFor([itemId])).get(itemId),
    );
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

  async setProgress(
    id: string,
    itemId: string,
    actor: RequirementActorContext,
    dto: SetProgressDto,
  ): Promise<RequirementProgressResult> {
    const row = await this.requireRequirement(id, actor.userId);
    const role = await this.access.findAppRole(actor.userId);
    if (!canSetProgress(role)) {
      throw progressForbidden();
    }
    await this.iterations.assertRowWritable(row);
    this.assertNotArchived(row);
    const before = await this.requireItem(id, itemId);

    const updated = await this.requirements.setProgress(
      id,
      itemId,
      dto.expectedRowVersion,
      dto.progress,
      { id: actor.userId, login: actor.userLogin },
    );
    if (!updated) {
      throw requirementItemStale(dto.expectedRowVersion);
    }

    let readyForQaNotified = false;
    if (before.progress !== updated.progress) {
      await this.recordEvent(
        REQUIREMENT_EVENTS.progressChanged,
        row,
        actor.userId,
        {
          itemId,
          itemTitle: updated.title,
          from: before.progress,
          to: updated.progress,
        },
      );
    }
    if (dto.progress === 'done') {
      readyForQaNotified = await this.onMarkedDone(row, updated, actor, dto);
    }

    return {
      item: this.toItem(
        updated,
        role,
        row,
        (await this.testCategoriesFor([itemId])).get(itemId),
      ),
      readyForQaNotified,
    };
  }

  private async onMarkedDone(
    row: QaChecklistRow,
    item: QaChecklistItemRow,
    actor: RequirementActorContext,
    dto: SetProgressDto,
  ): Promise<boolean> {
    if (!row.delivery_project_id || !row.iteration_id) {
      return false;
    }
    const note = dto.note ?? null;
    const returned = await this.projectRuns.findReturnedOpenRunItems(
      row.iteration_id,
      item.id,
    );
    const previousVerifiers: Array<string | null> = [];
    for (const runItem of returned) {
      const reset = await this.runs.requestRetest(
        runItem.run_id,
        runItem.id,
        { id: actor.userId, login: actor.userLogin },
        note,
      );
      if (reset) {
        previousVerifiers.push(runItem.verified_by);
      }
    }

    const notifications = this.notificationEventsService;
    if (!notifications) {
      return false;
    }
    const project = await this.projectContext.findProject(
      row.delivery_project_id,
    );
    if (!project) {
      return false;
    }
    const anchor = await this.projectContext.anchorProjectId(project);
    const [qaIds, eligiblePreviousVerifiers] = await Promise.all([
      this.access.listWorkspaceQaIds(
        project.groupId,
        project.deliveryProjectId,
      ),
      this.access.filterProjectRecipients(
        project.groupId,
        project.deliveryProjectId,
        previousVerifiers,
      ),
    ]);
    const recipients = this.dedupeExcludingActor(
      [...eligiblePreviousVerifiers, ...qaIds],
      actor.userId,
    );
    if (recipients.length === 0) {
      return false;
    }
    const body = [
      `${row.name} in ${project.name}.`,
      note ? this.truncate(note, NOTE_TRUNCATE_LENGTH) : null,
    ]
      .filter((part): part is string => Boolean(part))
      .join(' ');
    await Promise.all(
      recipients.map((userId) =>
        notifications.record({
          userId,
          projectId: anchor,
          workspaceId: project.groupId,
          eventCode: READY_FOR_QA_EVENT,
          title: `Ready for QA: "${item.title}"`,
          body,
        }),
      ),
    );
    return true;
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
    return {
      id: item.id,
      position: item.position,
      title: item.title,
      acceptanceCriteria: item.acceptance_criteria,
      verificationType: item.verification_type,
      testIdentifier: item.test_identifier,
      progress: item.progress,
      progressBy: item.progress_by
        ? { id: item.progress_by, login: item.progress_by_login ?? '' }
        : null,
      progressAt: item.progress_at,
      rowVersion: item.row_version,
      canSetProgress: canSetProgress(role) && !requirement.archived_at,
      testCategories,
      ...(item.due_date !== undefined || item.priority !== undefined
        ? {
            dueDate: toDateOnly(item.due_date),
            priority: item.priority ?? null,
          }
        : {}),
    };
  }

  private dedupeExcludingActor(
    ids: Array<string | null | undefined>,
    excludeUserId: string,
  ): string[] {
    const set = new Set<string>();
    for (const id of ids) {
      if (id && id !== excludeUserId) {
        set.add(id);
      }
    }
    return [...set];
  }

  private truncate(value: string, max: number): string {
    return value.length > max ? `${value.slice(0, max)}…` : value;
  }

  private async recordEvent(
    eventCode: string,
    row: QaChecklistRow,
    actorUserId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.auditEventsService.recordBestEffort({
      workspaceId: row.workspace_id,
      actorUserId,
      eventCode,
      message: `QA requirement "${row.name}" ${eventCode.split('.').pop()}`,
      metadata: {
        requirementId: row.id,
        deliveryProjectId: row.delivery_project_id,
        ...metadata,
      },
    });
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
