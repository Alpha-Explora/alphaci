import { randomUUID } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';
import type { StoryImage } from '@alphaci/api-contracts';

import type {
  StoredImage,
  StoryImageRow,
} from '../../infrastructure/story-images.repository';
import { qaAttachmentsUnavailable } from '../qa-checklists/qa-errors';
import {
  QA_ATTACHMENT_STORAGE,
  QA_ATTACHMENT_URL_TTL_SECONDS,
  type QaAttachmentStoragePort,
} from './qa-attachment-storage.port';
import type { UploadedQaAttachmentFile } from './qa-attachments.fields';
import { uploadedImage } from './uploaded-image';

@Injectable()
export class StoryImageFiles {
  private readonly logger = new Logger(StoryImageFiles.name);

  constructor(
    @Inject(QA_ATTACHMENT_STORAGE)
    private readonly storage: QaAttachmentStoragePort,
  ) {}

  async store(
    itemId: string,
    files: ReadonlyArray<UploadedQaAttachmentFile | undefined>,
  ): Promise<StoredImage[]> {
    const images = files.map((file) => uploadedImage(file));
    if (images.length > 0) this.requireStorage();
    const stored: StoredImage[] = [];
    for (const { bytes, extension, contentType, width, height } of images) {
      const id = randomUUID();
      const storagePath = `stories/${itemId}/${id}.${extension}`;
      try {
        await this.storage.upload(storagePath, bytes, contentType);
      } catch (error) {
        this.logger.error(`Story image upload failed: ${String(error)}`);
        await this.remove(stored.map((image) => image.storagePath));
        throw qaAttachmentsUnavailable();
      }
      stored.push({
        id,
        storagePath,
        contentType,
        byteSize: bytes.length,
        width,
        height,
      });
    }
    return stored;
  }

  async keepIf<Saved>(
    images: readonly StoredImage[],
    save: () => Promise<Saved | null>,
  ): Promise<Saved | null> {
    const undo = () => this.remove(images.map((image) => image.storagePath));
    try {
      const saved = await save();
      if (saved === null) await undo();
      return saved;
    } catch (error) {
      await undo();
      throw error;
    }
  }

  async remove(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    try {
      await this.storage.remove(paths);
    } catch (error) {
      this.logger.warn(
        `Could not remove ${String(paths.length)} story image file(s): ${String(error)}`,
      );
    }
  }

  async render(rows: readonly StoryImageRow[]): Promise<StoryImage[]> {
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

  private requireStorage(): void {
    if (!this.storage.isConfigured()) throw qaAttachmentsUnavailable();
  }
}
