import { badRequest } from '#kernel/http/coded-errors';
import {
  QA_ATTACHMENT_MAX_BYTES,
  QA_ATTACHMENT_MAX_DIMENSION,
  inspectQaAttachmentImage,
  type QaAttachmentImageInfo,
} from '../../domain/qa-attachment-image.rules';
import {
  qaAttachmentTooLarge,
  qaAttachmentType,
} from '../qa-checklists/qa-errors';
import type { UploadedQaAttachmentFile } from './qa-attachments.fields';

export interface UploadedImage extends QaAttachmentImageInfo {
  bytes: Buffer;
}

export function uploadedImage(
  file: UploadedQaAttachmentFile | undefined,
): UploadedImage {
  if (!file?.buffer || file.buffer.length === 0) {
    throw badRequest('QA_ATTACHMENT_FILE_REQUIRED', 'file is required.');
  }
  if (file.buffer.length > QA_ATTACHMENT_MAX_BYTES) {
    throw qaAttachmentTooLarge('A screenshot may be at most 3 MB.');
  }
  const image = inspectQaAttachmentImage(file.buffer);
  if (!image) throw qaAttachmentType();
  if (
    image.width > QA_ATTACHMENT_MAX_DIMENSION ||
    image.height > QA_ATTACHMENT_MAX_DIMENSION
  ) {
    throw qaAttachmentTooLarge(
      `A screenshot may be at most ${QA_ATTACHMENT_MAX_DIMENSION}x${QA_ATTACHMENT_MAX_DIMENSION} pixels.`,
    );
  }
  return { ...image, bytes: file.buffer };
}
