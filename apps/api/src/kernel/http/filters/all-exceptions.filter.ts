import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

interface ErrorEnvelope extends Record<string, unknown> {
  statusCode: number;
  message: string;
  error: string;
  correlationId: string | null;
  timestamp: string;
  path: string;
}

const INVALID_INPUT_SQLSTATES = new Set([
  '22P02',
  '22007',
  '22008',
  '22003',
  '22001',
  '23514',
]);

function invalidInputSqlState(exception: unknown): string | null {
  if (typeof exception !== 'object' || exception === null) return null;
  const code = (exception as { code?: unknown }).code;
  return typeof code === 'string' && INVALID_INPUT_SQLSTATES.has(code)
    ? code
    : null;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request & { correlationId?: string }>();
    const response = ctx.getResponse<Response>();

    let statusCode: number;
    let message: string;
    let error: string;
    let extras: Record<string, unknown> = {};

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        error = exception.message;
      } else if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null
      ) {
        const resp = exceptionResponse as Record<string, unknown>;
        message =
          typeof resp['message'] === 'string'
            ? resp['message']
            : Array.isArray(resp['message'])
              ? (resp['message'] as string[]).join('; ')
              : exception.message;
        error =
          typeof resp['error'] === 'string' ? resp['error'] : exception.message;
        extras = resp;
      } else {
        message = exception.message;
        error = exception.message;
      }
      this.logger.warn(
        `HTTP ${statusCode} on ${request.method} ${request.url}: ${message}`,
      );
    } else if (invalidInputSqlState(exception)) {
      statusCode = HttpStatus.BAD_REQUEST;
      message = 'A value in the request is not valid.';
      error = 'Bad Request';
      extras = { code: 'INVALID_INPUT' };
      this.logger.warn(
        `HTTP 400 on ${request.method} ${request.url}: Postgres ${String(invalidInputSqlState(exception))} ${exception instanceof Error ? exception.message : ''}`,
      );
    } else {
      statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
      message = 'Internal Server Error';
      error = 'Internal Server Error';

      if (process.env['NODE_ENV'] !== 'production') {
        this.logger.error(
          `Unhandled exception: ${String(exception)}`,
          exception instanceof Error ? exception.stack : undefined,
        );
      } else {
        const exceptionName =
          exception instanceof Error ? exception.name : typeof exception;
        this.logger.error(
          `Unhandled exception on ${request.url} [${exceptionName}]`,
        );
      }
    }

    const correlationId: string | null =
      request.correlationId ??
      (typeof request.headers['x-correlation-id'] === 'string'
        ? request.headers['x-correlation-id']
        : null);

    const body: ErrorEnvelope = {
      ...extras,
      statusCode,
      message,
      error,
      correlationId,
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    if (statusCode === 429) {
      response.setHeader('Retry-After', '60');
    }

    response.status(statusCode).json(body);
  }
}
