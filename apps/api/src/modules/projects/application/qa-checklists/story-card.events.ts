import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
import type { QaChecklistRow } from '../../infrastructure/qa-checklists.repository';
import { QaProjectContextService } from './qa-project-context.service';
import type { RequirementActorContext } from './qa-requirements.contracts';
import type { CardPlan } from './story-card.planner';

export const PROJECT_STORY_ASSIGNED_EVENT = 'project.story.assigned';
const STORY_MOVED_EVENT = 'project.story.moved';

@Injectable()
export class StoryCardEvents {
  private readonly logger = new Logger(StoryCardEvents.name);

  constructor(
    private readonly context: QaProjectContextService,
    @Inject(AuditEventPublisher)
    private readonly audit: Pick<AuditEventPublisher, 'recordBestEffort'>,
    @Inject(NotificationEventPublisher)
    private readonly notifications: Pick<NotificationEventPublisher, 'record'>,
  ) {}

  async record(
    requirement: QaChecklistRow,
    plan: CardPlan,
    actor: RequirementActorContext,
  ): Promise<void> {
    await this.recordMove(requirement, plan, actor);
    await this.recordAssignee(requirement, plan, actor);
  }

  private async recordMove(
    requirement: QaChecklistRow,
    { card, move }: CardPlan,
    actor: RequirementActorContext,
  ): Promise<void> {
    if (!move) return;
    const { from, target } = move;
    if (target.stage !== from.stage || target.id === from.id) return;
    await this.recordStory(STORY_MOVED_EVENT, requirement, card, actor, {
      message: `"${card.title}" moved to ${target.name}`,
      metadata: { fromColumn: from.name, toColumn: target.name },
    });
  }

  private async recordAssignee(
    requirement: QaChecklistRow,
    { card, assignee }: CardPlan,
    actor: RequirementActorContext,
  ): Promise<void> {
    if (assignee === undefined) return;
    if ((assignee?.id ?? null) === card.assignee_id) return;
    await this.recordStory(
      PROJECT_STORY_ASSIGNED_EVENT,
      requirement,
      card,
      actor,
      {
        message: assignee?.login
          ? `"${card.title}" assigned to @${assignee.login}`
          : `"${card.title}" assigned to nobody`,
        metadata: {
          fromAssignee: card.assignee_login,
          toAssignee: assignee?.login ?? null,
        },
      },
    );
    if (assignee && assignee.id !== actor.userId)
      await this.notifyAssignee(requirement, card, assignee.id, actor);
  }

  private async recordStory(
    eventCode: string,
    requirement: QaChecklistRow,
    card: CardPlan['card'],
    actor: RequirementActorContext,
    event: { message: string; metadata: Record<string, unknown> },
  ): Promise<void> {
    await this.audit.recordBestEffort({
      workspaceId: requirement.workspace_id,
      actorUserId: actor.userId,
      eventCode,
      message: event.message,
      metadata: {
        deliveryProjectId: requirement.delivery_project_id,
        itemId: card.id,
        itemTitle: card.title,
        featureName: requirement.name,
        ...event.metadata,
      },
    });
  }

  private async notifyAssignee(
    requirement: QaChecklistRow,
    card: CardPlan['card'],
    assigneeId: string,
    actor: RequirementActorContext,
  ): Promise<void> {
    try {
      const project = requirement.delivery_project_id
        ? await this.context.findProject(requirement.delivery_project_id)
        : null;
      if (!project) return;
      await this.notifications.record({
        userId: assigneeId,
        projectId: await this.context.anchorProjectId(project),
        workspaceId: project.groupId,
        eventCode: PROJECT_STORY_ASSIGNED_EVENT,
        title: `Story for you in ${project.name}`,
        body: `${card.title}, from ${actor.userName ?? actor.userLogin}.`,
      });
    } catch (error) {
      this.logger.warn(
        `Story ${card.id} was assigned but notifying failed: ${String(error)}`,
      );
    }
  }
}
