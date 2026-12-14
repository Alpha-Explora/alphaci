export const DEFAULT_RETRY_AFTER_MS = 60_000;

const RATE_LIMIT_REASON = /\b429\b|rate[\s_-]?limit/i;

export function isRateLimitReason(reason: string | null | undefined): boolean {
  return typeof reason === 'string' && RATE_LIMIT_REASON.test(reason);
}

export function cooldownEnd(
  now: number,
  retryAfterMs: number | undefined,
): number {
  return now + (retryAfterMs ?? DEFAULT_RETRY_AFTER_MS);
}

export function secondsUntil(until: number, now: number): number {
  return Math.max(0, Math.ceil((until - now) / 1000));
}

export function rateLimitNotice(label: string, seconds: number): string {
  const wait = seconds > 0 ? `retrying in ${String(seconds)}s` : 'retrying now';
  return `${label} is limiting log reads · ${wait}`;
}

export const LEGACY_RATE_LIMIT_TEXT =
  'The host is rate-limiting log reads right now. Retry in a minute.';
