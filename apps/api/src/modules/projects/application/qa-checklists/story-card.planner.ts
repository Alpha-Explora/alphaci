import { Injectable } from '@nestjs/common';
import type { TodoPerson } from '@alphaci/api-contracts';

import {
  badRequest,
  conflict,
  forbidden,
  notFound,
} from '#kernel/http/coded-errors';
import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import {
  columnOf,
  DEFAULT_BOARD_COLUMNS,
  moveStages,
  STAGE_PROGRESS,
  storyStage,
  type BoardColumnShape,
  type BoardStage,
} from '../../domain/project-board.rules';
import {
  ProjectBoardRepository,
  type BoardStoryRow,
} from '../../infrastructure/project-board.repository';
import type { QaChecklistRow } from '../../infrastructure/qa-checklists.repository';
import { QaAccessService } from './qa-access.service';

export const BOARD_COLUMN_UNKNOWN_MESSAGE =
  'The columns have changed since you opened them. Reload and try again.';

export const BOARD_TEAM_ROLES: ReadonlySet<PlatformAppRole> = new Set([
  'lead',
  'member',
  'qa',
  'admin',
]);

export interface PlannedMove {
  from: BoardColumnShape;
  target: BoardColumnShape;
  storedColumnId: string | null;
  progress: (typeof STAGE_PROGRESS)[keyof typeof STAGE_PROGRESS] | null;
}

export interface CardPlan {
  card: Pick<BoardStoryRow, 'id' | 'title' | 'assignee_id' | 'assignee_login'>;
  move: PlannedMove | null;
  assignee: TodoPerson | null | undefined;
}

export function personOnTeam(
  team: readonly TodoPerson[],
  personId: string,
): TodoPerson {
  const person = team.find(({ id }) => id === personId);
  if (!person) {
    throw badRequest(
      'BOARD_ASSIGNEE_INVALID',
      'Assign the story to someone on this Project team.',
    );
  }
  return person;
}

@Injectable()
export class StoryCardPlanner {
  constructor(
    private readonly board: ProjectBoardRepository,
    private readonly access: QaAccessService,
  ) {}

  async plan(
    requirement: QaChecklistRow,
    itemId: string,
    role: PlatformAppRole,
    change: { columnId?: string; assigneeId?: string | null },
  ): Promise<CardPlan | null> {
    if (change.columnId === undefined && change.assigneeId === undefined)
      return null;
    const card = await this.findCard(requirement, itemId);
    return {
      card,
      move: change.columnId
        ? await this.planMove(requirement, card, role, change.columnId)
        : null,
      assignee:
        change.assigneeId === undefined
          ? undefined
          : await this.resolveAssignee(requirement, role, change.assigneeId),
    };
  }

  private async findCard(
    requirement: QaChecklistRow,
    itemId: string,
  ): Promise<BoardStoryRow> {
    const stories = requirement.iteration_id
      ? await this.board.listStories(requirement.iteration_id)
      : [];
    const card = stories.find(({ id }) => id === itemId);
    if (!card) {
      throw notFound(
        'BOARD_CARD_NOT_FOUND',
        'This story is no longer on the board.',
      );
    }
    return card;
  }

  private async planMove(
    requirement: QaChecklistRow,
    card: BoardStoryRow,
    role: PlatformAppRole,
    columnId: string,
  ): Promise<PlannedMove> {
    const stored = await this.board.listColumns(
      requirement.delivery_project_id ?? '',
    );
    const columns = stored.length > 0 ? stored : DEFAULT_BOARD_COLUMNS;
    const target = columns.find(({ id }) => id === columnId);
    if (!target)
      throw conflict('BOARD_COLUMN_UNKNOWN', BOARD_COLUMN_UNKNOWN_MESSAGE);
    const stage = storyStage(card);
    if (!moveStages(role, stage, true).includes(target.stage))
      throw moveRefused(target.stage);
    return {
      from: columnOf(columns, stage, card.column_id),
      target,
      storedColumnId: stored.length > 0 ? target.id : null,
      progress:
        target.stage === stage || target.stage === 'done'
          ? null
          : STAGE_PROGRESS[target.stage],
    };
  }

  private async resolveAssignee(
    requirement: QaChecklistRow,
    role: PlatformAppRole,
    assigneeId: string | null,
  ): Promise<TodoPerson | null> {
    if (!BOARD_TEAM_ROLES.has(role)) {
      throw forbidden(
        'BOARD_ASSIGN_FORBIDDEN',
        'Your role cannot assign stories.',
      );
    }
    if (!assigneeId) return null;
    const team = await this.access.listWorkspaceMembers(
      requirement.workspace_id,
      requirement.delivery_project_id ?? '',
    );
    return personOnTeam(team, assigneeId);
  }
}

function moveRefused(target: BoardStage) {
  return forbidden(
    'BOARD_MOVE_FORBIDDEN',
    target === 'done'
      ? 'A story reaches Done when QA passes it.'
      : 'You cannot move this story to that column.',
  );
}
