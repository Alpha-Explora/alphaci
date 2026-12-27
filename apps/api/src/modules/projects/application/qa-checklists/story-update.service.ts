import { Inject, Injectable } from '@nestjs/common';

import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import { badRequest, notFound } from '#kernel/http/coded-errors';
import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import { isDateOnly } from '../../domain/backlog-schedule.rules';
import { canSetProgress } from '../../domain/qa-run-access.rules';
import {
  QaChecklistsRepository,
  type QaChecklistItemRow,
  type QaChecklistRow,
} from '../../infrastructure/qa-checklists.repository';
import {
  QaRequirementsRepository,
  type StoryWrite,
} from '../../infrastructure/qa-requirements.repository';
import {
  QaTestCasesRepository,
  toTestCategories,
} from '../../infrastructure/qa-test-cases.repository';
import type { UpdateStoryDto } from './dto/update-story.dto';
import { ProjectIterationsService } from './project-iterations.service';
import { QaAccessService } from './qa-access.service';
import {
  progressForbidden,
  requirementArchived,
  requirementItemStale,
  requirementManageForbidden,
} from './qa-errors';
import type {
  RequirementActorContext,
  RequirementProgressResult,
} from './qa-requirements.contracts';
import { ReadyForQaNotifier } from './ready-for-qa.notifier';
import { REQUIREMENT_EVENTS, requirementEvent } from './requirement-events';
import { toRequirementItem } from './requirement-item.assembly';
import { StoryCardEvents } from './story-card.events';
import { StoryCardPlanner, type CardPlan } from './story-card.planner';

const TEXT_FIELDS = [
  'title',
  'acceptanceCriteria',
  'verificationType',
  'testIdentifier',
] as const;
const SCHEDULE_FIELDS = ['dueDate', 'priority'] as const;

function pick<Field extends keyof UpdateStoryDto>(
  dto: UpdateStoryDto,
  fields: readonly Field[],
): Pick<UpdateStoryDto, Field> | null {
  const sent = fields.filter((field) => dto[field] !== undefined);
  if (sent.length === 0) return null;
  return Object.fromEntries(sent.map((field) => [field, dto[field]])) as Pick<
    UpdateStoryDto,
    Field
  >;
}

interface SavedStory {
  requirement: QaChecklistRow;
  before: QaChecklistItemRow;
  after: QaChecklistItemRow;
  write: StoryWrite;
  plan: CardPlan | null;
}

@Injectable()
export class StoryUpdateService {
  constructor(
    private readonly checklists: QaChecklistsRepository,
    private readonly requirements: QaRequirementsRepository,
    private readonly testCases: QaTestCasesRepository,
    private readonly access: QaAccessService,
    private readonly iterations: ProjectIterationsService,
    private readonly cards: StoryCardPlanner,
    private readonly cardEvents: StoryCardEvents,
    private readonly readyForQa: ReadyForQaNotifier,
    @Inject(AuditEventPublisher)
    private readonly audit: Pick<AuditEventPublisher, 'recordBestEffort'>,
  ) {}

  async update(
    requirementId: string,
    itemId: string,
    actor: RequirementActorContext,
    dto: UpdateStoryDto,
  ): Promise<RequirementProgressResult> {
    assertUsable(dto);
    const requirement = await this.requireRequirement(
      requirementId,
      actor.userId,
    );
    const role = await this.access.findAppRole(actor.userId);
    await this.assertAllowed(role, actor.userId, dto);
    await this.iterations.assertRowWritable(requirement);
    if (requirement.archived_at) throw requirementArchived();
    const before = await this.requirements.findItem(requirementId, itemId);
    if (!before)
      throw notFound(
        'REQUIREMENT_ITEM_NOT_FOUND',
        'Requirement item not found',
      );

    const plan = await this.cards.plan(requirement, itemId, role, dto);
    const write = storyWrite(dto, plan, actor);
    const expected =
      dto.expectedRowVersion ?? (write.progress ? before.row_version : null);
    const after = await this.requirements.updateStory(
      requirementId,
      itemId,
      expected,
      write,
    );
    if (!after) throw requirementItemStale(expected ?? before.row_version);

    const saved = { requirement, before, after, write, plan };
    await this.recordChanges(saved, actor);
    const categories = await this.testCases.listByItemIds([itemId]);
    return {
      item: toRequirementItem(
        after,
        role,
        requirement,
        toTestCategories(categories.get(itemId) ?? []),
      ),
      readyForQaNotified:
        write.progress === 'done' &&
        (await this.readyForQa.announce({
          requirement,
          story: after,
          actor,
          note: dto.note ?? null,
        })),
    };
  }

  private async requireRequirement(
    id: string,
    userId: string,
  ): Promise<QaChecklistRow> {
    const row = await this.checklists.findById(id);
    const visible =
      row !== null &&
      (await this.access.canAccessProject(
        userId,
        row.workspace_id,
        row.delivery_project_id,
      ));
    if (!visible)
      throw notFound('REQUIREMENT_NOT_FOUND', 'Requirement not found');
    return row;
  }

  private async assertAllowed(
    role: PlatformAppRole,
    userId: string,
    dto: UpdateStoryDto,
  ): Promise<void> {
    const edits = pick(dto, [...TEXT_FIELDS, ...SCHEDULE_FIELDS]) !== null;
    if (edits && !(await this.access.canManage(userId)))
      throw requirementManageForbidden();
    if (dto.progress !== undefined && !canSetProgress(role))
      throw progressForbidden();
  }

  private async recordChanges(
    { requirement, before, after, write, plan }: SavedStory,
    actor: RequirementActorContext,
  ): Promise<void> {
    const record = (eventCode: string, metadata: Record<string, unknown>) =>
      this.audit.recordBestEffort(
        requirementEvent(eventCode, requirement, actor.userId, {
          itemId: after.id,
          itemTitle: after.title,
          ...metadata,
        }),
      );
    if (write.text) {
      await record(REQUIREMENT_EVENTS.updated, {
        fields: ['items'],
        change: 'edited',
      });
    }
    if (write.schedule) {
      await record(REQUIREMENT_EVENTS.updated, {
        fields: ['items'],
        change: 'scheduled',
        ...write.schedule,
      });
    }
    if (before.progress !== after.progress) {
      await record(REQUIREMENT_EVENTS.progressChanged, {
        from: before.progress,
        to: after.progress,
      });
    }
    if (plan) await this.cardEvents.record(requirement, plan, actor);
  }
}

function assertUsable(dto: UpdateStoryDto): void {
  const versioned = pick(dto, [...TEXT_FIELDS, 'progress']) !== null;
  const other = pick(dto, [...SCHEDULE_FIELDS, 'columnId', 'assigneeId']);
  if (!versioned && !other) {
    throw badRequest(
      'STORY_UPDATE_EMPTY',
      'Send at least one field to change.',
    );
  }
  if (versioned && dto.expectedRowVersion === undefined) {
    throw badRequest(
      'STORY_VERSION_REQUIRED',
      'Send expectedRowVersion with a change to the text or the progress.',
    );
  }
  if (dto.progress !== undefined && dto.columnId !== undefined) {
    throw badRequest(
      'STORY_PROGRESS_AND_COLUMN',
      'Send progress or columnId. A column sets the progress itself.',
    );
  }
  if (dto.dueDate && !isDateOnly(dto.dueDate)) {
    throw badRequest(
      'ITEM_SCHEDULE_DATE_INVALID',
      'dueDate must be a real calendar date',
    );
  }
}

function storyWrite(
  dto: UpdateStoryDto,
  plan: CardPlan | null,
  actor: RequirementActorContext,
): StoryWrite {
  const text = pick(dto, TEXT_FIELDS);
  return {
    text: text?.title === undefined ? text : { ...text, title: titleOf(dto) },
    schedule: pick(dto, SCHEDULE_FIELDS),
    progress: dto.progress ?? plan?.move?.progress ?? null,
    progressBy: { id: actor.userId, login: actor.userLogin },
    card: plan && {
      ...(plan.move ? { columnId: plan.move.storedColumnId } : {}),
      ...(plan.assignee === undefined ? {} : { assignee: plan.assignee }),
    },
  };
}

function titleOf(dto: UpdateStoryDto): string {
  const title = dto.title?.trim() ?? '';
  if (!title) throw badRequest('STORY_TITLE_BLANK', 'title must not be blank');
  return title;
}
