import { ApiError } from '@/shared/api/request';
import { serverErrorMessage } from '@/shared/api/error-message';

export function apiErrorReason(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;

  return serverErrorMessage(error.status, error.details) ?? fallback;
}
