import { Injectable } from '@nestjs/common';

import { notFound } from '#kernel/http/coded-errors';
import {
  QaChecklistsRepository,
  type QaChecklistItemRow,
  type QaChecklistRow,
} from '../../infrastructure/qa-checklists.repository';
import { QaRequirementsRepository } from '../../infrastructure/qa-requirements.repository';
import { ProjectIterationsService } from '../qa-checklists/project-iterations.service';
import { QaAccessService } from '../qa-checklists/qa-access.service';
import { requirementArchived } from '../qa-checklists/qa-errors';

export interface StoryRef {
  requirementId: string;
  itemId: string;
}

export interface Story {
  requirement: QaChecklistRow;
  item: QaChecklistItemRow;
}

@Injectable()
export class StoryAccess {
  constructor(
    private readonly checklists: QaChecklistsRepository,
    private readonly requirements: QaRequirementsRepository,
    private readonly access: QaAccessService,
    private readonly iterations: ProjectIterationsService,
  ) {}

  async readable(
    { requirementId, itemId }: StoryRef,
    userId: string,
  ): Promise<Story> {
    const requirement = await this.checklists.findById(requirementId);
    if (!requirement || !(await this.canRead(requirement, userId)))
      throw notFound('REQUIREMENT_NOT_FOUND', 'Requirement not found');
    const item = await this.requirements.findItem(requirementId, itemId);
    if (!item)
      throw notFound(
        'REQUIREMENT_ITEM_NOT_FOUND',
        'Requirement item not found',
      );
    return { requirement, item };
  }

  async writable(ref: StoryRef, userId: string): Promise<Story> {
    const story = await this.readable(ref, userId);
    await this.iterations.assertRowWritable(story.requirement);
    if (story.requirement.archived_at) throw requirementArchived();
    return story;
  }

  canRead(requirement: QaChecklistRow, userId: string): Promise<boolean> {
    return this.access.canAccessProject(
      userId,
      requirement.workspace_id,
      requirement.delivery_project_id,
    );
  }

  canManage(userId: string): Promise<boolean> {
    return this.access.canManage(userId);
  }
}
