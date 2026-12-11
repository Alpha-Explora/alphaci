export const DEFAULT_RATE_LIMIT_RETRY_AFTER_MS = 30_000;

export class ProviderRateLimitedError extends Error {
  constructor(
    readonly provider: string,
    readonly retryAfterMs: number,
  ) {
    super(
      `${provider} rate limit exceeded; retry in ${String(Math.ceil(retryAfterMs / 1000))}s`,
    );
    this.name = 'ProviderRateLimitedError';
  }
}

export function parseRetryAfterMs(
  header: string | null | undefined,
  now: number = Date.now(),
  fallbackMs: number = DEFAULT_RATE_LIMIT_RETRY_AFTER_MS,
): number {
  const value = header?.trim();
  if (!value) {
    return fallbackMs;
  }

  if (/^\d+(\.\d+)?$/.test(value)) {
    const ms = Math.ceil(Number(value) * 1000);
    return ms > 0 ? ms : fallbackMs;
  }

  const at = Date.parse(value);
  if (Number.isFinite(at)) {
    const ms = at - now;
    return ms > 0 ? ms : fallbackMs;
  }

  return fallbackMs;
}
