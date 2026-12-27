import { Inject, Injectable } from '@nestjs/common';

import { NotificationEventPublisher } from '#kernel/events/platform-event-publisher.js';
import type {
  QaChecklistItemRow,
  QaChecklistRow,
} from '../../infrastructure/qa-checklists.repository';
import { QaProjectRunsRepository } from '../../infrastructure/qa-project-runs.repository';
import { QaRunsRepository } from '../../infrastructure/qa-runs.repository';
import { QaAccessService } from './qa-access.service';
import {
  QaProjectContextService,
  type QaProjectContext,
} from './qa-project-context.service';
import type { RequirementActorContext } from './qa-requirements.contracts';

const READY_FOR_QA_EVENT = 'qa.item.retest_requested';
const NOTE_MAX = 300;

interface ReadyStory {
  requirement: QaChecklistRow;
  story: QaChecklistItemRow;
  actor: RequirementActorContext;
  note: string | null;
}

@Injectable()
export class ReadyForQaNotifier {
  constructor(
    private readonly projectRuns: QaProjectRunsRepository,
    private readonly runs: QaRunsRepository,
    private readonly access: QaAccessService,
    private readonly projectContext: QaProjectContextService,
    @Inject(NotificationEventPublisher)
    private readonly notifications: Pick<NotificationEventPublisher, 'record'>,
  ) {}

  async announce(ready: ReadyStory): Promise<boolean> {
    const { delivery_project_id: projectId, iteration_id: iterationId } =
      ready.requirement;
    if (!projectId || !iterationId) return false;
    const previousVerifiers = await this.requestRetests(iterationId, ready);
    const project = await this.projectContext.findProject(projectId);
    if (!project) return false;
    const recipients = await this.recipients(
      project,
      previousVerifiers,
      ready.actor.userId,
    );
    if (recipients.length === 0) return false;
    await this.notify(project, recipients, ready);
    return true;
  }

  private async requestRetests(
    iterationId: string,
    { story, actor, note }: ReadyStory,
  ): Promise<Array<string | null>> {
    const returned = await this.projectRuns.findReturnedOpenRunItems(
      iterationId,
      story.id,
    );
    const verifiers: Array<string | null> = [];
    for (const runItem of returned) {
      const reset = await this.runs.requestRetest(
        runItem.run_id,
        runItem.id,
        { id: actor.userId, login: actor.userLogin },
        note,
      );
      if (reset) verifiers.push(runItem.verified_by);
    }
    return verifiers;
  }

  private async recipients(
    project: QaProjectContext,
    previousVerifiers: Array<string | null>,
    actorId: string,
  ): Promise<string[]> {
    const [qaIds, verifiers] = await Promise.all([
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
    return [...new Set([...verifiers, ...qaIds])].filter(
      (id): id is string => Boolean(id) && id !== actorId,
    );
  }

  private async notify(
    project: QaProjectContext,
    recipients: readonly string[],
    { requirement, story, note }: ReadyStory,
  ): Promise<void> {
    const projectId = await this.projectContext.anchorProjectId(project);
    const body = [`${requirement.name} in ${project.name}.`, shorten(note)]
      .filter(Boolean)
      .join(' ');
    await Promise.all(
      recipients.map((userId) =>
        this.notifications.record({
          userId,
          projectId,
          workspaceId: project.groupId,
          eventCode: READY_FOR_QA_EVENT,
          title: `Ready for QA: "${story.title}"`,
          body,
        }),
      ),
    );
  }
}

function shorten(note: string | null): string | null {
  return note && note.length > NOTE_MAX ? `${note.slice(0, NOTE_MAX)}…` : note;
}
