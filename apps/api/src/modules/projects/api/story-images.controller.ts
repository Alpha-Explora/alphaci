import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Request } from 'express';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import {
  CapabilityGuard,
  RequiresCapability,
} from '#kernel/composition/index.js';
import type { UploadedQaAttachmentFile } from '../application/qa-runs/qa-attachments.fields';
import { StoryImagesService } from '../application/qa-runs/story-images.service';
import { actorContext, requireUserId } from './qa-request-context';
import { QaAttachmentFileInterceptor } from './qa-run-attachments.controller';

@Controller('requirements/:id/items/:itemId/images')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class StoryImagesController {
  constructor(private readonly images: StoryImagesService) {}

  @Get()
  list(
    @Req() req: Request,
    @Param('id') requirementId: string,
    @Param('itemId') itemId: string,
  ) {
    return this.images.list({ requirementId, itemId }, requireUserId(req));
  }

  @Post()
  @UseInterceptors(QaAttachmentFileInterceptor)
  add(
    @Req() req: Request,
    @Param('id') requirementId: string,
    @Param('itemId') itemId: string,
    @UploadedFile() file: UploadedQaAttachmentFile | undefined,
  ) {
    return this.images.add({ requirementId, itemId }, actorContext(req), file);
  }

  @Delete(':imageId')
  @HttpCode(204)
  async remove(
    @Req() req: Request,
    @Param('id') requirementId: string,
    @Param('itemId') itemId: string,
    @Param('imageId') imageId: string,
  ): Promise<void> {
    await this.images.remove(
      { requirementId, itemId },
      actorContext(req),
      imageId,
    );
  }
}
