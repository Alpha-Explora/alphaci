import { Inject, Injectable, Logger } from '@nestjs/common';
import type {
  StoryComment,
  StoryCommentList,
  StoryImage,
} from '@alphaci/api-contracts';

import {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
import { badRequest, forbidden, notFound } from '#kernel/http/coded-errors';
import {
  StoryCommentsRepository,
  type StoryCommentRow,
} from '../../infrastructure/story-comments.repository';
import { QaProjectContextService } from '../qa-checklists/qa-project-context.service';
import type { RequirementActorContext } from '../qa-checklists/qa-requirements.contracts';
import type { UploadedQaAttachmentFile } from './qa-attachments.fields';
import { StoryAccess, type Story, type StoryRef } from './story-access';
import { StoryImageFiles } from './story-image-files';

export const COMMENT_IMAGES_MAX = 4;
const COMMENT_MAX_LENGTH = 4000;
const EXCERPT_LENGTH = 140;
const COMMENTED_EVENT = 'project.story.commented';
const COMMENT_REMOVED_EVENT = 'project.story.comment_removed';

function commentText(raw: unknown, imageCount: number): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text && imageCount === 0)
    throw badRequest('STORY_COMMENT_EMPTY', 'Write something or add an image.');
  if (text.length > COMMENT_MAX_LENGTH)
    throw badRequest(
      'STORY_COMMENT_TOO_LONG',
      `A comment may be at most ${String(COMMENT_MAX_LENGTH)} characters.`,
    );
  return text;
}

function excerpt(text: string): string {
  if (!text) return 'Added an image.';
  const line = text.replace(/\s+/g, ' ');
  return line.length > EXCERPT_LENGTH
    ? `${line.slice(0, EXCERPT_LENGTH).trimEnd()}…`
    : line;
}

function commentNotFound() {
  return notFound('STORY_COMMENT_NOT_FOUND', 'Comment not found');
}

@Injectable()
export class StoryCommentsService {
  private readonly logger = new Logger(StoryCommentsService.name);

  constructor(
    private readonly comments: StoryCommentsRepository,
    private readonly files: StoryImageFiles,
    private readonly stories: StoryAccess,
    private readonly context: QaProjectContextService,
    @Inject(AuditEventPublisher)
    private readonly audit: Pick<AuditEventPublisher, 'recordBestEffort'>,
    @Inject(NotificationEventPublisher)
    private readonly notifications: Pick<NotificationEventPublisher, 'record'>,
  ) {}

  async list(ref: StoryRef, userId: string): Promise<StoryCommentList> {
    await this.stories.readable(ref, userId);
    const rows = await this.comments.listByItem(ref.itemId);
    return { items: await this.render(ref.itemId, rows, userId) };
  }

  async add(
    ref: StoryRef,
    actor: RequirementActorContext,
    input: { body: unknown; files: readonly UploadedQaAttachmentFile[] },
  ): Promise<StoryComment> {
    const story = await this.stories.writable(ref, actor.userId);
    const body = commentText(input.body, input.files.length);
    const images = await this.files.store(ref.itemId, input.files);
    const row = await this.files.keepIf(images, () =>
      this.comments.insert({
        itemId: ref.itemId,
        body,
        createdBy: actor.userId,
        createdByLogin: actor.userLogin,
        images,
      }),
    );
    const [comment] = row
      ? await this.render(ref.itemId, [row], actor.userId)
      : [];
    if (!comment) throw new Error('The saved comment could not be read');
    await this.record(COMMENTED_EVENT, story, actor);
    await this.notify(story, actor, body);
    return comment;
  }

  async remove(
    ref: StoryRef,
    actor: RequirementActorContext,
    commentId: string,
  ): Promise<void> {
    const story = await this.stories.writable(ref, actor.userId);
    const row = await this.comments.find(ref.itemId, commentId);
    if (!row) throw commentNotFound();
    if (
      row.created_by !== actor.userId &&
      !(await this.stories.canManage(actor.userId))
    ) {
      throw forbidden(
        'STORY_COMMENT_FORBIDDEN',
        'Only the person who wrote a comment, a Product owner or an admin can delete it.',
      );
    }
    const paths = await this.comments.delete(ref.itemId, commentId);
    if (!paths) throw commentNotFound();
    await this.files.remove(paths);
    await this.record(COMMENT_REMOVED_EVENT, story, actor);
  }

  private async render(
    itemId: string,
    rows: readonly StoryCommentRow[],
    userId: string,
  ): Promise<StoryComment[]> {
    if (rows.length === 0) return [];
    const shown = new Set(rows.map(({ id }) => id));
    const imageRows = (await this.comments.listImages(itemId)).filter((image) =>
      shown.has(image.comment_id),
    );
    const images = new Map(
      (await this.files.render(imageRows)).map((image) => [image.id, image]),
    );
    const canManage = await this.stories.canManage(userId);
    return rows.map((row) => ({
      id: row.id,
      body: row.body,
      createdByLogin: row.created_by_login,
      createdAt: new Date(row.created_at).toISOString(),
      canDelete: canManage || row.created_by === userId,
      images: imageRows
        .filter((image) => image.comment_id === row.id)
        .map((image) => images.get(image.id))
        .filter((image): image is StoryImage => image !== undefined),
    }));
  }

  private async record(
    eventCode: string,
    { requirement, item }: Story,
    actor: RequirementActorContext,
  ): Promise<void> {
    await this.audit.recordBestEffort({
      workspaceId: requirement.workspace_id,
      actorUserId: actor.userId,
      eventCode,
      message:
        eventCode === COMMENTED_EVENT
          ? `Comment on "${item.title}"`
          : `Comment on "${item.title}" deleted`,
      metadata: {
        deliveryProjectId: requirement.delivery_project_id,
        itemId: item.id,
        itemTitle: item.title,
        featureName: requirement.name,
      },
    });
  }

  private async notify(
    { requirement, item }: Story,
    actor: RequirementActorContext,
    body: string,
  ): Promise<void> {
    try {
      const project = requirement.delivery_project_id
        ? await this.context.findProject(requirement.delivery_project_id)
        : null;
      if (!project) return;
      const projectId = await this.context.anchorProjectId(project);
      for (const userId of await this.comments.peopleInvolved(item.id)) {
        if (userId === actor.userId) continue;
        if (!(await this.stories.canRead(requirement, userId))) continue;
        await this.notifications.record({
          userId,
          projectId,
          workspaceId: project.groupId,
          eventCode: COMMENTED_EVENT,
          title: `${actor.userName ?? actor.userLogin} commented in ${project.name}`,
          body: `${item.title}: ${excerpt(body)}`,
        });
      }
    } catch (error) {
      this.logger.warn(
        `A comment on story ${item.id} was saved but notifying failed: ${String(error)}`,
      );
    }
  }
}
