import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

declare module 'express' {
  interface Request {
    correlationId?: string;
  }
}

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const existing = req.headers['x-correlation-id'];

    const sanitized =
      typeof existing === 'string'
        ? existing.replace(/[^a-zA-Z0-9\-_]/g, '').slice(0, 128)
        : '';

    const correlationId: string =
      sanitized.length > 0 ? sanitized : crypto.randomUUID();

    req.correlationId = correlationId;
    res.setHeader('X-Correlation-ID', correlationId);

    next();
  }
}
