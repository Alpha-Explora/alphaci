import { Inject, Injectable, Logger } from '@nestjs/common';
import type { StoryImportResult } from '@alphaci/api-contracts';

import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import { badRequest } from '#kernel/http/coded-errors';
import {
  groupStories,
  type ImportedFeature,
  type StoryRowProblem,
} from '../../domain/story-import.rules';
import { QaProjectRunsRepository } from '../../infrastructure/qa-project-runs.repository';
import {
  StoryImportRepository,
  type ImportedFeatureResult,
} from '../../infrastructure/story-import.repository';
import type { ImportStoriesDto } from './dto/import-stories.dto';
import { ProjectIterationsService } from './project-iterations.service';
import { QaAccessService } from './qa-access.service';
import { requirementManageForbidden } from './qa-errors';
import { QaProjectContextService } from './qa-project-context.service';
import {
  QA_REQUIREMENT_BATCH_MAX,
  QA_REQUIREMENT_MAX_ITEMS,
} from './qa-requirements.contracts';

const ROW_MESSAGES: Readonly<Record<StoryRowProblem, string>> = {
  blank: 'A Feature and a User story are required.',
  date: 'The due date is not a real date.',
  duplicate: 'This story appears twice in its Feature.',
};

@Injectable()
export class StoryImportService {
  private readonly logger = new Logger(StoryImportService.name);

  constructor(
    private readonly stories: StoryImportRepository,
    private readonly projectRuns: QaProjectRunsRepository,
    private readonly context: QaProjectContextService,
    private readonly access: QaAccessService,
    private readonly iterations: ProjectIterationsService,
    @Inject(AuditEventPublisher)
    private readonly audit: Pick<AuditEventPublisher, 'recordBestEffort'>,
  ) {}

  async importStories(
    deliveryProjectId: string,
    userId: string,
    dto: ImportStoriesDto,
  ): Promise<StoryImportResult> {
    const project = await this.context.requireProject(
      deliveryProjectId,
      userId,
    );
    if (!(await this.access.canManage(userId))) {
      throw requirementManageForbidden();
    }
    const iteration =
      await this.iterations.ensureActiveIteration(deliveryProjectId);
    this.iterations.assertWritable(iteration);

    const results = await this.stories.importFeatures(
      {
        workspaceId: project.groupId,
        deliveryProjectId,
        iterationId: iteration.id,
        createdBy: userId,
        maxStories: QA_REQUIREMENT_MAX_ITEMS,
      },
      this.featuresOf(dto),
    );
    const total = (count: (result: ImportedFeatureResult) => number) =>
      results.reduce((sum, result) => sum + count(result), 0);
    const summary = {
      added: total(({ added }) => added),
      skipped: total(({ skipped }) => skipped),
      newFeatures: total(({ created }) => Number(created)),
    };
    for (const result of results) {
      if (result.added > 0) {
        await this.record(project.groupId, deliveryProjectId, userId, result);
      }
    }
    if (summary.added > 0) await this.addToOpenRuns(iteration.id);
    return summary;
  }

  private featuresOf(dto: ImportStoriesDto): ImportedFeature[] {
    const grouped = groupStories(dto.rows);
    if ('problem' in grouped) {
      throw badRequest(
        'STORY_IMPORT_ROW_INVALID',
        `Row ${String(grouped.index + 1)}: ${ROW_MESSAGES[grouped.problem]}`,
        { index: grouped.index },
      );
    }
    if (grouped.features.length > QA_REQUIREMENT_BATCH_MAX) {
      throw badRequest(
        'STORY_IMPORT_TOO_MANY_FEATURES',
        `Import at most ${String(QA_REQUIREMENT_BATCH_MAX)} Features at a time.`,
      );
    }
    return grouped.features;
  }

  private async record(
    workspaceId: string,
    deliveryProjectId: string,
    actorUserId: string,
    result: ImportedFeatureResult,
  ): Promise<void> {
    await this.audit.recordBestEffort({
      workspaceId,
      actorUserId,
      eventCode: result.created
        ? 'qa.requirement.created'
        : 'qa.requirement.updated',
      message: `${String(result.added)} stories imported into "${result.name}"`,
      metadata: {
        requirementId: result.requirementId,
        deliveryProjectId,
        name: result.name,
        kind: 'functional',
        change: 'imported',
        itemCount: result.added,
      },
    });
  }

  private async addToOpenRuns(iterationId: string): Promise<void> {
    try {
      await this.projectRuns.appendMissingItemsToOpenRuns(iterationId);
    } catch (error) {
      this.logger.warn(
        `Stories were imported into Iteration ${iterationId} but adding them to its open QA runs failed: ${String(error)}`,
      );
    }
  }
}
