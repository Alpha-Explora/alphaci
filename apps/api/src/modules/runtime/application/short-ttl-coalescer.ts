export class ShortTtlCoalescer<T> {
  private readonly inFlight = new Map<string, Promise<T>>();
  private readonly settled = new Map<string, { value: T; expiresAt: number }>();

  run(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
    const hit = this.settled.get(key);
    if (hit && hit.expiresAt > Date.now()) {
      return Promise.resolve(hit.value);
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      return pending;
    }

    const request = (async () => load())()
      .then((value) => {
        if (ttlMs > 0) {
          this.remember(key, value, ttlMs);
        }
        return value;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });
    this.inFlight.set(key, request);

    return request;
  }

  private remember(key: string, value: T, ttlMs: number): void {
    const now = Date.now();
    for (const [entryKey, entry] of this.settled) {
      if (entry.expiresAt <= now) {
        this.settled.delete(entryKey);
      }
    }
    this.settled.set(key, { value, expiresAt: now + ttlMs });
  }
}
