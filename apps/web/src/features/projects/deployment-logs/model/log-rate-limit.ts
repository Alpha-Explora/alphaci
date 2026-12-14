export const DEFAULT_RETRY_AFTER_MS = 60_000;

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

export function rateLimitRetryNotice(label: string, seconds: number): string {
  const wait =
    seconds > 0 ? `try again in ${String(seconds)}s` : 'you can try again now';
  return `${label} is limiting log reads · ${wait}`;
}
