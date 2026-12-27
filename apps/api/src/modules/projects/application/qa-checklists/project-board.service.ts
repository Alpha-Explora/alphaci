import { Inject, Injectable } from '@nestjs/common';
import type { BoardCard, ProjectBoard } from '@alphaci/api-contracts';

import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
} from '#kernel/http/coded-errors';
import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import { toDateOnly } from '../../domain/backlog-schedule.rules';
import {
  columnOf,
  columnsProblem,
  DEFAULT_BOARD_COLUMNS,
  moveStages,
  placeCard,
  sortColumns,
  storyQaResult,
  storyStage,
  type BoardColumnShape,
  type ColumnsProblem,
} from '../../domain/project-board.rules';
import { isIterationWritable } from '../../domain/project-iteration.rules';
import { QaChecklistsRepository } from '../../infrastructure/qa-checklists.repository';
import {
  ProjectBoardRepository,
  type BoardStoryRow,
} from '../../infrastructure/project-board.repository';
import type { ProjectIterationRow } from '../../infrastructure/project-iterations.repository';
import type {
  SaveBoardColumnsDto,
  UpdateBoardCardDto,
} from './dto/project-board.dto';
import { ProjectIterationsService } from './project-iterations.service';
import { QaAccessService } from './qa-access.service';
import {
  QaProjectContextService,
  type QaProjectContext,
} from './qa-project-context.service';
import type { RequirementActorContext } from './qa-requirements.contracts';
import {
  BOARD_COLUMN_UNKNOWN_MESSAGE,
  BOARD_TEAM_ROLES,
} from './story-card.planner';
import { StoryUpdateService } from './story-update.service';

const COLUMNS_CHANGED_EVENT = 'project.board.columns_changed';

const COLUMN_MESSAGES: Readonly<Record<ColumnsProblem, string>> = {
  BOARD_COLUMNS_LIMIT: 'A board can have at most 12 columns.',
  BOARD_STAGE_EMPTY: 'Keep at least one column in every stage.',
  BOARD_COLUMN_NAME_INVALID: 'Give every column a name of 1 to 40 characters.',
  BOARD_COLUMN_NAME_TAKEN: 'Two columns cannot have the same name.',
  BOARD_COLUMN_UNKNOWN: BOARD_COLUMN_UNKNOWN_MESSAGE,
  BOARD_COLUMN_STAGE_FIXED:
    'A column stays in its stage. Add a new column in the other stage instead.',
};

interface BoardState {
  project: QaProjectContext;
  iteration: ProjectIterationRow;
  role: PlatformAppRole;
  stored: BoardColumnShape[];
  columns: readonly BoardColumnShape[];
  stories: BoardStoryRow[];
}

function stateOf(story: BoardStoryRow) {
  return {
    progress: story.progress,
    verification: story.verification,
    accepted: story.accepted,
  };
}

@Injectable()
export class ProjectBoardService {
  constructor(
    private readonly board: ProjectBoardRepository,
    private readonly checklists: QaChecklistsRepository,
    private readonly context: QaProjectContextService,
    private readonly access: QaAccessService,
    private readonly iterations: ProjectIterationsService,
    private readonly stories: StoryUpdateService,
    @Inject(AuditEventPublisher)
    private readonly audit: Pick<AuditEventPublisher, 'recordBestEffort'>,
  ) {}

  async get(deliveryProjectId: string, userId: string): Promise<ProjectBoard> {
    return this.toBoard(await this.read(deliveryProjectId, userId), userId);
  }

  async updateCard(
    deliveryProjectId: string,
    itemId: string,
    actor: RequirementActorContext,
    dto: UpdateBoardCardDto,
  ): Promise<ProjectBoard> {
    const state = await this.read(deliveryProjectId, actor.userId);
    const story = state.stories.find(({ id }) => id === itemId);
    if (!story) {
      throw notFound(
        'BOARD_CARD_NOT_FOUND',
        'This story is no longer on the board.',
      );
    }
    await this.stories.update(story.requirement_id, story.id, actor, {
      ...dto,
      ...(dto.columnId && dto.expectedRowVersion === undefined
        ? { expectedRowVersion: story.row_version }
        : {}),
    });
    return this.get(deliveryProjectId, actor.userId);
  }

  async saveColumns(
    deliveryProjectId: string,
    userId: string,
    dto: SaveBoardColumnsDto,
  ): Promise<ProjectBoard> {
    const state = await this.read(deliveryProjectId, userId);
    if (!(await this.access.canManage(userId))) {
      throw forbidden(
        'BOARD_COLUMNS_FORBIDDEN',
        'Only a Product owner or an admin can change the columns.',
      );
    }
    const problem = columnsProblem(dto.columns, state.columns);
    if (problem === 'BOARD_COLUMN_UNKNOWN')
      throw conflict(problem, COLUMN_MESSAGES[problem]);
    if (problem) throw badRequest(problem, COLUMN_MESSAGES[problem]);

    const columns = sortColumns(dto.columns).map((column) => ({
      ...column,
      name: column.name.trim(),
    }));
    const saved = await this.board.saveColumns({
      deliveryProjectId,
      storedIds: state.stored.map(({ id }) => id),
      columns,
      placements: state.stories.map((story) => {
        const stage = storyStage(stateOf(story));
        const columnId = columnOf(state.columns, stage, story.column_id).id;
        return {
          itemId: story.id,
          columnIndex: placeCard({ columnId, stage }, columns, dto.moves ?? []),
        };
      }),
    });
    if (!saved) {
      throw conflict(
        'BOARD_COLUMN_UNKNOWN',
        COLUMN_MESSAGES.BOARD_COLUMN_UNKNOWN,
      );
    }
    await this.audit.recordBestEffort({
      workspaceId: state.project.groupId,
      actorUserId: userId,
      eventCode: COLUMNS_CHANGED_EVENT,
      message: `Board columns of "${state.project.name}" changed`,
      metadata: { deliveryProjectId, columns: columns.map(({ name }) => name) },
    });
    return this.get(deliveryProjectId, userId);
  }

  private async read(
    deliveryProjectId: string,
    userId: string,
  ): Promise<BoardState> {
    const project = await this.context.requireProject(
      deliveryProjectId,
      userId,
    );
    const iteration =
      await this.iterations.ensureActiveIteration(deliveryProjectId);
    const [role, stored, stories] = await Promise.all([
      this.access.findAppRole(userId),
      this.board.listColumns(deliveryProjectId),
      this.board.listStories(iteration.id),
    ]);
    const columns = stored.length > 0 ? stored : DEFAULT_BOARD_COLUMNS;
    return { project, iteration, role, stored, columns, stories };
  }

  private listPeople(project: QaProjectContext) {
    return this.access.listWorkspaceMembers(
      project.groupId,
      project.deliveryProjectId,
    );
  }

  private async toBoard(
    state: BoardState,
    userId: string,
  ): Promise<ProjectBoard> {
    const [people, features, canManage] = await Promise.all([
      this.listPeople(state.project),
      this.checklists.listByIteration(state.iteration.id, {
        includeArchived: false,
      }),
      this.access.canManage(userId),
    ]);
    const writable = isIterationWritable(state.iteration.status);
    return {
      iteration: this.iterations.toRef(state.iteration),
      viewerId: userId,
      columns: state.columns.map(({ id, stage, name, color }) => ({
        id,
        stage,
        name,
        color,
      })),
      cards: state.stories.map((story) => this.toCard(state, story, writable)),
      features: features.map(({ id, name }) => ({ id, name })),
      people,
      permissions: {
        canManage,
        canAssign: writable && BOARD_TEAM_ROLES.has(state.role),
      },
    };
  }

  private toCard(
    state: BoardState,
    story: BoardStoryRow,
    writable: boolean,
  ): BoardCard {
    const stage = storyStage(stateOf(story));
    return {
      id: story.id,
      requirementId: story.requirement_id,
      featureName: story.requirement_name,
      title: story.title,
      acceptanceCriteria: story.acceptance_criteria,
      columnId: columnOf(state.columns, stage, story.column_id).id,
      moveStages: moveStages(state.role, stage, writable),
      qaResult: storyQaResult(stateOf(story)),
      assignee: story.assignee_id
        ? { id: story.assignee_id, login: story.assignee_login }
        : null,
      dueDate: toDateOnly(story.due_date),
      priority: story.priority,
      testCaseCount: story.test_case_count,
      rowVersion: story.row_version,
    };
  }
}
