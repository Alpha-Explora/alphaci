import { createHash } from 'node:crypto';

import {
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Inject,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';

import {
  QA_ATTACHMENT_STORAGE,
  type QaAttachmentStoragePort,
} from '../application/qa-runs/qa-attachment-storage.port';
import { QueryString } from '#kernel/http/query-string.decorator';

export const QA_ATTACHMENT_CONTENT_RATE_LIMIT = { ttl: 60_000, limit: 300 };

export const QA_ATTACHMENT_CACHE_MAX_AGE_SECONDS = 300;

@Controller('qa-attachments')
export class QaAttachmentContentController {
  constructor(
    @Inject(QA_ATTACHMENT_STORAGE)
    private readonly storage: QaAttachmentStoragePort,
  ) {}

  @Get('content')
  @Throttle({ default: QA_ATTACHMENT_CONTENT_RATE_LIMIT })
  async getContent(
    @QueryString('path') path: string | undefined,
    @QueryString('exp') exp: string | undefined,
    @QueryString('sig') sig: string | undefined,
    @Res() res: Response,
    @Headers('if-none-match') ifNoneMatch?: string,
  ): Promise<void> {
    const object =
      typeof path === 'string' &&
      typeof sig === 'string' &&
      /^\d{1,12}$/.test(String(exp))
        ? await this.storage.readSignedLink(path, Number(exp), sig)
        : null;
    if (!object) {
      throw new ForbiddenException(
        'This attachment link is invalid or has expired.',
      );
    }

    const etag = `"${createHash('sha256').update(object.bytes).digest('base64url')}"`;
    res.setHeader('ETag', etag);
    res.setHeader(
      'Cache-Control',
      `private, max-age=${String(QA_ATTACHMENT_CACHE_MAX_AGE_SECONDS)}`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    if (etagMatches(ifNoneMatch, etag)) {
      res.status(304).end();
      return;
    }

    res.setHeader('Content-Type', object.contentType);
    res.setHeader('Content-Length', String(object.bytes.length));
    res.status(200).end(object.bytes);
  }
}

function etagMatches(header: string | undefined, etag: string): boolean {
  if (!header) {
    return false;
  }
  return header
    .split(',')
    .map((candidate) => candidate.trim().replace(/^W\//, ''))
    .some((candidate) => candidate === '*' || candidate === etag);
}
