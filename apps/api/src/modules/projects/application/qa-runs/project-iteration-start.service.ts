import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
import type { ProjectIterationRow } from '../../infrastructure/project-iterations.repository';
import type { StartedIteration } from '../qa-checklists/project-iterations.contracts';
import {
  iterationActive,
  iterationCarryInvalid,
  iterationGoalInvalid,
  iterationStartForbidden,
} from '../qa-checklists/project-iterations.errors';
import { ProjectIterationsService } from '../qa-checklists/project-iterations.service';
import { QaAccessService } from '../qa-checklists/qa-access.service';
import {
  QaProjectContextService,
  type QaProjectContext,
} from '../qa-checklists/qa-project-context.service';
import type { QaRunActorContext } from './qa-runs.contracts';
import type { RevisionType } from '../../domain/iteration-version.rules';

export const QA_ITERATION_STARTED_EVENT = 'qa.iteration.started';

export const ITERATION_GOAL_MAX_LENGTH = 120;
const NOTIFICATION_BODY_TRUNCATE_LENGTH = 300;

export interface StartIterationInput {
  goal?: string | null;
  carryOver?: { requirementItemIds?: string[] };
  revisionType?: RevisionType;
}

@Injectable()
export class ProjectIterationStartService {
  private readonly logger = new Logger(ProjectIterationStartService.name);

  constructor(
    private readonly access: QaAccessService,
    private readonly projectContext: QaProjectContextService,
    private readonly iterations: ProjectIterationsService,
    @Inject(AuditEventPublisher)
    private readonly auditEventsService: AuditEventPublisher,
    @Inject(NotificationEventPublisher)
    private readonly notificationEventsService: NotificationEventPublisher,
  ) {}

  async start(
    deliveryProjectId: string,
    actor: QaRunActorContext,
    input: StartIterationInput,
  ): Promise<StartedIteration> {
    const project = await this.projectContext.requireProject(
      deliveryProjectId,
      actor.userId,
    );
    if (!(await this.access.canManage(actor.userId))) {
      throw iterationStartForbidden();
    }
    const goal = this.normalizeGoal(input.goal);

    const source =
      await this.iterations.ensureActiveIteration(deliveryProjectId);
    if (source.status === 'active') {
      throw iterationActive(source.number);
    }

    const carried = [...new Set(input.carryOver?.requirementItemIds ?? [])];
    if (carried.length > 0) {
      throw iterationCarryInvalid(carried);
    }
    const iteration = await this.iterations.startNext({
      source,
      startedBy: actor.userId,
      startedByLogin: actor.userLogin,
      goal,
      revisionType: input.revisionType ?? 'minor',
    });

    await this.announce(project, iteration, goal, actor);
    return { iteration: this.iterations.toIteration(iteration) };
  }

  private normalizeGoal(goal: string | null | undefined): string | null {
    const trimmed = (goal ?? '').trim();
    if (trimmed.length > ITERATION_GOAL_MAX_LENGTH) {
      throw iterationGoalInvalid();
    }
    return trimmed === '' ? null : trimmed;
  }

  private async announce(
    project: QaProjectContext,
    iteration: ProjectIterationRow,
    goal: string | null,
    actor: QaRunActorContext,
  ): Promise<void> {
    try {
      const anchor = await this.projectContext.anchorProjectId(project);
      await this.auditEventsService.recordProjectEvent({
        workspaceId: project.groupId,
        projectId: anchor,
        actorUserId: actor.userId,
        eventCode: QA_ITERATION_STARTED_EVENT,
        message: `Iteration ${String(iteration.number)} of Project "${project.name}" was started`,
        metadata: {
          deliveryProjectId: project.deliveryProjectId,
          iterationId: iteration.id,
          number: iteration.number,
        },
      });
      await this.notifyTeam(project, iteration, goal, actor, anchor);
    } catch (error) {
      this.logger.warn(
        `Iteration ${iteration.id} was started but announcing it failed: ${String(error)}`,
      );
    }
  }

  private async notifyTeam(
    project: QaProjectContext,
    iteration: ProjectIterationRow,
    goal: string | null,
    actor: QaRunActorContext,
    anchor: string | null,
  ): Promise<void> {
    const notifications = this.notificationEventsService;
    if (!notifications || !anchor) {
      return;
    }
    const [leadsAndDevelopers, qa] = await Promise.all([
      this.access.listWorkspaceLeadAndDeveloperIds(
        project.groupId,
        project.deliveryProjectId,
      ),
      this.access.listWorkspaceQaIds(
        project.groupId,
        project.deliveryProjectId,
      ),
    ]);
    const recipients = new Set(
      [...leadsAndDevelopers, ...qa].filter((id) => id !== actor.userId),
    );
    if (recipients.size === 0) {
      return;
    }
    const fresh = 'It starts with an empty checklist.';
    const body = this.truncate(
      goal ? `Goal: ${goal}. ${fresh}` : fresh,
      NOTIFICATION_BODY_TRUNCATE_LENGTH,
    );
    await Promise.all(
      [...recipients].map((userId) =>
        notifications.record({
          userId,
          projectId: anchor,
          eventCode: QA_ITERATION_STARTED_EVENT,
          title: `Iteration ${String(iteration.number)} of ${project.name} started`,
          body,
        }),
      ),
    );
  }

  private truncate(value: string, max: number): string {
    return value.length > max ? `${value.slice(0, max)}...` : value;
  }
}
