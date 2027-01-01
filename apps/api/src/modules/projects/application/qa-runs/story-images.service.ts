import { Inject, Injectable } from '@nestjs/common';
import type { StoryImage, StoryImageList } from '@alphaci/api-contracts';

import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import { conflict, notFound } from '#kernel/http/coded-errors';
import { StoryImagesRepository } from '../../infrastructure/story-images.repository';
import {
  qaAttachmentsUnavailable,
  requirementManageForbidden,
} from '../qa-checklists/qa-errors';
import type { RequirementActorContext } from '../qa-checklists/qa-requirements.contracts';
import {
  REQUIREMENT_EVENTS,
  requirementEvent,
} from '../qa-checklists/requirement-events';
import type { UploadedQaAttachmentFile } from './qa-attachments.fields';
import { StoryAccess, type Story, type StoryRef } from './story-access';
import { StoryImageFiles } from './story-image-files';

export const STORY_IMAGES_MAX = 10;

@Injectable()
export class StoryImagesService {
  constructor(
    private readonly images: StoryImagesRepository,
    private readonly files: StoryImageFiles,
    private readonly stories: StoryAccess,
    @Inject(AuditEventPublisher)
    private readonly audit: Pick<AuditEventPublisher, 'recordBestEffort'>,
  ) {}

  async list(ref: StoryRef, userId: string): Promise<StoryImageList> {
    await this.stories.readable(ref, userId);
    return {
      items: await this.files.render(await this.images.listByItem(ref.itemId)),
    };
  }

  async add(
    ref: StoryRef,
    actor: RequirementActorContext,
    file: UploadedQaAttachmentFile | undefined,
  ): Promise<StoryImage> {
    const story = await this.requireEditable(ref, actor.userId);
    const stored = await this.files.store(ref.itemId, [file]);
    const [image] = stored;
    if (!image) throw qaAttachmentsUnavailable();
    const row = await this.files.keepIf(stored, () =>
      this.images.insert({
        ...image,
        itemId: ref.itemId,
        createdBy: actor.userId,
        createdByLogin: actor.userLogin,
        maxPerStory: STORY_IMAGES_MAX,
      }),
    );
    if (!row) {
      throw conflict(
        'STORY_IMAGE_LIMIT',
        `A story holds at most ${String(STORY_IMAGES_MAX)} images. Remove one to add another.`,
      );
    }
    await this.record(story, actor, 'image_added');
    const [shown] = await this.files.render([row]);
    if (!shown) throw qaAttachmentsUnavailable();
    return shown;
  }

  async remove(
    ref: StoryRef,
    actor: RequirementActorContext,
    imageId: string,
  ): Promise<void> {
    const story = await this.requireEditable(ref, actor.userId);
    const row = await this.images.delete(ref.itemId, imageId);
    if (!row) throw notFound('STORY_IMAGE_NOT_FOUND', 'Image not found');
    await this.files.remove([row.storage_path]);
    await this.record(story, actor, 'image_removed');
  }

  async removeWithStory(
    itemId: string,
    deleteStory: () => Promise<void>,
  ): Promise<void> {
    const paths = await this.images.pathsOfStory(itemId);
    await deleteStory();
    await this.files.remove(paths);
  }

  private async requireEditable(ref: StoryRef, userId: string): Promise<Story> {
    await this.stories.readable(ref, userId);
    if (!(await this.stories.canManage(userId)))
      throw requirementManageForbidden();
    return this.stories.writable(ref, userId);
  }

  private async record(
    { requirement, item }: Story,
    actor: RequirementActorContext,
    change: 'image_added' | 'image_removed',
  ): Promise<void> {
    await this.audit.recordBestEffort(
      requirementEvent(REQUIREMENT_EVENTS.updated, requirement, actor.userId, {
        fields: ['items'],
        itemId: item.id,
        itemTitle: item.title,
        change,
      }),
    );
  }
}
