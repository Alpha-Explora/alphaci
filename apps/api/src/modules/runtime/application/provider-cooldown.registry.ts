export const MAX_COOLDOWN_BACKOFF_MS = 120_000;

interface CooldownEntry {
  until: number;
  strikes: number;
}

export class ProviderCooldownRegistry {
  private readonly entries = new Map<string, CooldownEntry>();

  remainingMs(key: string, now: number = Date.now()): number {
    const entry = this.entries.get(key);

    return entry && entry.until > now ? entry.until - now : 0;
  }

  untilMs(key: string, now: number = Date.now()): number {
    const entry = this.entries.get(key);

    return entry && entry.until > now ? entry.until : 0;
  }

  trip(
    key: string,
    retryAfterMs: number,
    now: number = Date.now(),
  ): { retryAfterMs: number; started: boolean } {
    const active = this.remainingMs(key, now);
    if (active > 0) {
      return { retryAfterMs: active, started: false };
    }

    const strikes = this.entries.get(key)?.strikes ?? 0;
    const effective = Math.max(
      retryAfterMs,
      Math.min(MAX_COOLDOWN_BACKOFF_MS, retryAfterMs * 2 ** strikes),
    );
    this.entries.set(key, { until: now + effective, strikes: strikes + 1 });

    return { retryAfterMs: effective, started: true };
  }

  recordSuccess(key: string): void {
    if (this.remainingMs(key) === 0) {
      this.entries.delete(key);
    }
  }
}
