import { randomUUID } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';
import type { StoryImage, StoryImageList } from '@alphaci/api-contracts';

import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import { conflict, notFound } from '#kernel/http/coded-errors';
import {
  QaChecklistsRepository,
  type QaChecklistItemRow,
  type QaChecklistRow,
} from '../../infrastructure/qa-checklists.repository';
import { QaRequirementsRepository } from '../../infrastructure/qa-requirements.repository';
import {
  StoryImagesRepository,
  type StoryImageRow,
} from '../../infrastructure/story-images.repository';
import { ProjectIterationsService } from '../qa-checklists/project-iterations.service';
import { QaAccessService } from '../qa-checklists/qa-access.service';
import {
  qaAttachmentsUnavailable,
  requirementArchived,
  requirementManageForbidden,
} from '../qa-checklists/qa-errors';
import type { RequirementActorContext } from '../qa-checklists/qa-requirements.contracts';
import {
  REQUIREMENT_EVENTS,
  requirementEvent,
} from '../qa-checklists/requirement-events';
import {
  QA_ATTACHMENT_STORAGE,
  QA_ATTACHMENT_URL_TTL_SECONDS,
  type QaAttachmentStoragePort,
} from './qa-attachment-storage.port';
import type { UploadedQaAttachmentFile } from './qa-attachments.fields';
import { uploadedImage } from './uploaded-image';

export const STORY_IMAGES_MAX = 10;

interface StoryRef {
  requirementId: string;
  itemId: string;
}

interface Story {
  requirement: QaChecklistRow;
  item: QaChecklistItemRow;
}

@Injectable()
export class StoryImagesService {
  private readonly logger = new Logger(StoryImagesService.name);

  constructor(
    private readonly images: StoryImagesRepository,
    @Inject(QA_ATTACHMENT_STORAGE)
    private readonly storage: QaAttachmentStoragePort,
    private readonly checklists: QaChecklistsRepository,
    private readonly requirements: QaRequirementsRepository,
    private readonly access: QaAccessService,
    private readonly iterations: ProjectIterationsService,
    @Inject(AuditEventPublisher)
    private readonly audit: Pick<AuditEventPublisher, 'recordBestEffort'>,
  ) {}

  async list(ref: StoryRef, userId: string): Promise<StoryImageList> {
    await this.requireStory(ref, userId);
    return {
      items: await this.render(await this.images.listByItem(ref.itemId)),
    };
  }

  async add(
    ref: StoryRef,
    actor: RequirementActorContext,
    file: UploadedQaAttachmentFile | undefined,
  ): Promise<StoryImage> {
    const story = await this.requireEditable(ref, actor.userId);
    this.requireStorage();
    const { bytes, extension, contentType, width, height } =
      uploadedImage(file);
    const id = randomUUID();
    const storagePath = `stories/${ref.itemId}/${id}.${extension}`;
    await this.upload(storagePath, bytes, contentType);

    const row = await this.images
      .insert({
        id,
        itemId: ref.itemId,
        storagePath,
        contentType,
        byteSize: bytes.length,
        width,
        height,
        createdBy: actor.userId,
        createdByLogin: actor.userLogin,
        maxPerStory: STORY_IMAGES_MAX,
      })
      .catch(async (error: unknown) => {
        await this.removeFiles([storagePath]);
        throw error;
      });
    if (!row) {
      await this.removeFiles([storagePath]);
      throw conflict(
        'STORY_IMAGE_LIMIT',
        `A story holds at most ${String(STORY_IMAGES_MAX)} images. Remove one to add another.`,
      );
    }
    await this.record(story, actor, 'image_added');
    const [image] = await this.render([row]);
    if (!image) throw qaAttachmentsUnavailable();
    return image;
  }

  async remove(
    ref: StoryRef,
    actor: RequirementActorContext,
    imageId: string,
  ): Promise<void> {
    const story = await this.requireEditable(ref, actor.userId);
    const row = await this.images.delete(ref.itemId, imageId);
    if (!row) throw notFound('STORY_IMAGE_NOT_FOUND', 'Image not found');
    await this.removeFiles([row.storage_path]);
    await this.record(story, actor, 'image_removed');
  }

  async removeWithStory(
    itemId: string,
    deleteStory: () => Promise<void>,
  ): Promise<void> {
    const rows = await this.images.listByItem(itemId);
    await deleteStory();
    await this.removeFiles(rows.map((row) => row.storage_path));
  }

  private async requireStory(
    { requirementId, itemId }: StoryRef,
    userId: string,
  ): Promise<Story> {
    const requirement = await this.checklists.findById(requirementId);
    const visible =
      requirement !== null &&
      (await this.access.canAccessProject(
        userId,
        requirement.workspace_id,
        requirement.delivery_project_id,
      ));
    if (!visible)
      throw notFound('REQUIREMENT_NOT_FOUND', 'Requirement not found');
    const item = await this.requirements.findItem(requirementId, itemId);
    if (!item)
      throw notFound(
        'REQUIREMENT_ITEM_NOT_FOUND',
        'Requirement item not found',
      );
    return { requirement, item };
  }

  private async requireEditable(ref: StoryRef, userId: string): Promise<Story> {
    const story = await this.requireStory(ref, userId);
    if (!(await this.access.canManage(userId)))
      throw requirementManageForbidden();
    await this.iterations.assertRowWritable(story.requirement);
    if (story.requirement.archived_at) throw requirementArchived();
    return story;
  }

  private requireStorage(): void {
    if (!this.storage.isConfigured()) throw qaAttachmentsUnavailable();
  }

  private async upload(
    path: string,
    bytes: Buffer,
    contentType: string,
  ): Promise<void> {
    try {
      await this.storage.upload(path, bytes, contentType);
    } catch (error) {
      this.logger.error(`Story image upload failed: ${String(error)}`);
      throw qaAttachmentsUnavailable();
    }
  }

  private async removeFiles(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    try {
      await this.storage.remove(paths);
    } catch (error) {
      this.logger.warn(
        `Could not remove ${String(paths.length)} story image file(s): ${String(error)}`,
      );
    }
  }

  private async render(rows: StoryImageRow[]): Promise<StoryImage[]> {
    if (rows.length === 0) return [];
    this.requireStorage();
    const urls = await this.storage
      .signedUrls(rows.map((row) => row.storage_path))
      .catch((error: unknown) => {
        this.logger.error(`Story image signing failed: ${String(error)}`);
        throw qaAttachmentsUnavailable();
      });
    const urlExpiresAt = new Date(
      Date.now() + QA_ATTACHMENT_URL_TTL_SECONDS * 1000,
    ).toISOString();
    return rows.flatMap((row) => {
      const url = urls.get(row.storage_path);
      if (!url) return [];
      return [
        {
          id: row.id,
          contentType: row.content_type,
          byteSize: row.byte_size,
          width: row.width,
          height: row.height,
          createdByLogin: row.created_by_login,
          createdAt: new Date(row.created_at).toISOString(),
          url,
          urlExpiresAt,
        },
      ];
    });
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
