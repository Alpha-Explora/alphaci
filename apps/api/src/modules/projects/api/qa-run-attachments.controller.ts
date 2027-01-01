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
  PayloadTooLargeException,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import type { Observable } from 'rxjs';

import {
  CapabilityGuard,
  RequiresCapability,
} from '#kernel/composition/index.js';
import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { QA_ATTACHMENT_MAX_BYTES } from '../domain/qa-attachment-image.rules';
import { qaAttachmentTooLarge } from '../application/qa-checklists/qa-errors';
import {
  parseQaAttachmentFields,
  type UploadedQaAttachmentFile,
} from '../application/qa-runs/qa-attachments.fields';
import { QaRunAttachmentsService } from '../application/qa-runs/qa-run-attachments.service';
import { actorContext } from './qa-request-context';

const UploadInterceptor = FileInterceptor('file', {
  limits: {
    fileSize: QA_ATTACHMENT_MAX_BYTES + 1,
    files: 1,
    fields: 6,
    fieldSize: 2048,
    parts: 8,
  },
});

export function codedUploadError(error: unknown): unknown {
  return error instanceof PayloadTooLargeException
    ? qaAttachmentTooLarge('A screenshot may be at most 3 MB.')
    : error;
}

@Injectable()
export class QaAttachmentFileInterceptor
  extends UploadInterceptor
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

@Controller('delivery-projects/:deliveryProjectId/qa-runs/:runId')
@UseGuards(SessionAuthGuard, CapabilityGuard)
@RequiresCapability('projects.qa-checklists')
export class DeliveryProjectQaAttachmentsController {
  constructor(private readonly attachments: QaRunAttachmentsService) {}

  @Post('items/:itemId/attachments')
  @UseInterceptors(QaAttachmentFileInterceptor)
  add(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Param('runId') runId: string,
    @Param('itemId') itemId: string,
    @Body() body: Record<string, unknown> | undefined,
    @UploadedFile() file: UploadedQaAttachmentFile | undefined,
  ) {
    return this.attachments.add(
      deliveryProjectId,
      actorContext(req),
      runId,
      itemId,
      file,
      parseQaAttachmentFields(body),
    );
  }

  @Get('items/:itemId/attachments')
  listForItem(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Param('runId') runId: string,
    @Param('itemId') itemId: string,
  ) {
    return this.attachments.listForItem(
      deliveryProjectId,
      actorContext(req),
      runId,
      itemId,
    );
  }

  @Get('attachments')
  listForRun(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Param('runId') runId: string,
  ) {
    return this.attachments.listForRun(
      deliveryProjectId,
      actorContext(req),
      runId,
    );
  }

  @Delete('attachments/:attachmentId')
  @HttpCode(204)
  async remove(
    @Req() req: Request,
    @Param('deliveryProjectId') deliveryProjectId: string,
    @Param('runId') runId: string,
    @Param('attachmentId') attachmentId: string,
  ): Promise<void> {
    await this.attachments.remove(
      deliveryProjectId,
      actorContext(req),
      runId,
      attachmentId,
    );
  }
}
