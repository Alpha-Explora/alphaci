import { Injectable } from '@nestjs/common';

import { badRequest } from '#kernel/http/coded-errors';
import { isDateOnly } from '../../domain/backlog-schedule.rules';
import type {
  QaChecklistItemRow,
  QaChecklistRow,
} from '../../infrastructure/qa-checklists.repository';
import type { RequirementItemDto } from './dto/requirement-item.dto';
import { QaAccessService } from './qa-access.service';
import type { QaChecklistItemInput } from './qa-checklists.contracts';
import type { RequirementActorContext } from './qa-requirements.contracts';
import { StoryCardEvents } from './story-card.events';
import { personOnTeam } from './story-card.planner';

@Injectable()
export class NewStories {
  constructor(
    private readonly access: QaAccessService,
    private readonly events: StoryCardEvents,
  ) {}

  async prepare(
    project: { workspaceId: string; deliveryProjectId: string },
    items: readonly RequirementItemDto[],
  ): Promise<QaChecklistItemInput[]> {
    const team = items.some(({ assigneeId }) => assigneeId)
      ? await this.access.listWorkspaceMembers(
          project.workspaceId,
          project.deliveryProjectId,
        )
      : [];
    return items.map((item) => ({
      title: titleOf(item),
      acceptanceCriteria: item.acceptanceCriteria ?? null,
      targetPersona: 'all',
      verificationType: item.verificationType ?? 'manual',
      testIdentifier: item.testIdentifier ?? null,
      dueDate: dueDateOf(item),
      priority: item.priority ?? null,
      assignee: item.assigneeId ? personOnTeam(team, item.assigneeId) : null,
    }));
  }

  async announce(
    requirement: QaChecklistRow,
    inputs: readonly QaChecklistItemInput[],
    rows: readonly QaChecklistItemRow[],
    actor: RequirementActorContext,
  ): Promise<void> {
    for (const [index, { id, title }] of rows.entries()) {
      const assignee = inputs[index]?.assignee;
      if (!assignee) continue;
      await this.events.record(
        requirement,
        {
          card: { id, title, assignee_id: null, assignee_login: null },
          move: null,
          assignee,
        },
        actor,
      );
    }
  }
}

function titleOf({ title }: RequirementItemDto): string {
  const trimmed = title.trim();
  if (!trimmed)
    throw badRequest('STORY_TITLE_BLANK', 'title must not be blank');
  return trimmed;
}

function dueDateOf({ dueDate }: RequirementItemDto): string | null {
  if (dueDate && !isDateOnly(dueDate)) {
    throw badRequest(
      'ITEM_SCHEDULE_DATE_INVALID',
      'dueDate must be a real calendar date',
    );
  }
  return dueDate ?? null;
}
