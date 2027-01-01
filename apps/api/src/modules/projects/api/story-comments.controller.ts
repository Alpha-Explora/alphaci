import {
  Body,
  CallHandler,
  Controller,
  Delete,
  ExecutionContext,
  Get,
  HttpCode,
  Injectable,
  NestInterceptor,
  Param,
  Post,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import type { Observable } from 'rxjs';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import {
  CapabilityGuard,
  RequiresCapability,
} from '#kernel/composition/index.js';
import type { UploadedQaAttachmentFile } from '../application/qa-runs/qa-attachments.fields';
import {
  COMMENT_IMAGES_MAX,
  StoryCommentsService,
} from '../application/qa-runs/story-comments.service';
import { QA_ATTACHMENT_MAX_BYTES } from '../domain/qa-attachment-image.rules';
import { actorContext, requireUserId } from './qa-request-context';
import { codedUploadError } from './qa-run-attachments.controller';

const ImagesInterceptor = FilesInterceptor('images', COMMENT_IMAGES_MAX, {
  limits: {
    fileSize: QA_ATTACHMENT_MAX_BYTES + 1,
    files: COMMENT_IMAGES_MAX,
    fields: 1,
    fieldSize: 16 * 1024,
    parts: COMMENT_IMAGES_MAX + 1,
  },
});

@Injectable()
export class CommentImagesInterceptor
  extends ImagesInterceptor
  implements NestInterceptor
{
  override async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    try {
      return await super.intercept(context, next);
    } catch (error) {
      throw codedUploadError(error);
    }
  }
}

@Controller('requirements/:id/items/:itemId/comments')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class StoryCommentsController {
  constructor(private readonly comments: StoryCommentsService) {}

  @Get()
  list(
    @Req() req: Request,
    @Param('id') requirementId: string,
    @Param('itemId') itemId: string,
  ) {
    return this.comments.list({ requirementId, itemId }, requireUserId(req));
  }

  @Post()
  @UseInterceptors(CommentImagesInterceptor)
  add(
    @Req() req: Request,
    @Param('id') requirementId: string,
    @Param('itemId') itemId: string,
    @Body() body: Record<string, unknown> | undefined,
    @UploadedFiles() files: UploadedQaAttachmentFile[] | undefined,
  ) {
    return this.comments.add({ requirementId, itemId }, actorContext(req), {
      body: body?.['body'],
      files: Array.isArray(files) ? files : [],
    });
  }

  @Delete(':commentId')
  @HttpCode(204)
  async remove(
    @Req() req: Request,
    @Param('id') requirementId: string,
    @Param('itemId') itemId: string,
    @Param('commentId') commentId: string,
  ): Promise<void> {
    await this.comments.remove(
      { requirementId, itemId },
      actorContext(req),
      commentId,
    );
  }
}
