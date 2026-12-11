import { BadRequestException } from '@nestjs/common';

import { qaAttachmentKind } from '../qa-checklists/qa-errors';
import type { QaAttachmentSource } from './qa-runs.contracts';

export const QA_ATTACHMENT_CAPTION_MAX = 280;
export const QA_ATTACHMENT_MAX_PER_ITEM = 5;

const HUMAN_SOURCES: readonly QaAttachmentSource[] = [
  'capture',
  'paste',
  'upload',
];

export interface QaAttachmentUploadFields {
  kind: 'evidence';
  source: 'capture' | 'paste' | 'upload';
  caption: string | null;
}

export interface UploadedQaAttachmentFile {
  buffer: Buffer;
  size: number;
}

function text(
  body: Record<string, unknown> | undefined,
  key: string,
): string | undefined {
  const value = body?.[key];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new BadRequestException(`${key} must be a string.`);
  }
  return value;
}

export function parseQaAttachmentFields(
  body: Record<string, unknown> | undefined,
): QaAttachmentUploadFields {
  const kind = text(body, 'kind') ?? 'evidence';
  if (kind !== 'evidence') {
    throw qaAttachmentKind();
  }

  const source = text(body, 'source') ?? 'upload';
  if (!HUMAN_SOURCES.includes(source as QaAttachmentSource)) {
    throw new BadRequestException(
      'source must be one of capture, paste or upload.',
    );
  }

  const rawCaption = text(body, 'caption')?.trim();
  if (rawCaption && rawCaption.length > QA_ATTACHMENT_CAPTION_MAX) {
    throw new BadRequestException(
      `caption must be at most ${QA_ATTACHMENT_CAPTION_MAX} characters.`,
    );
  }

  return {
    kind,
    source: source as QaAttachmentUploadFields['source'],
    caption: rawCaption ? rawCaption : null,
  };
}
