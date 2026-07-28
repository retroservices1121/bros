/**
 * Short-TTL in-process cache (README 9.3). This is the ONLY place live market
 * values live between fetches — they are never written to PostgreSQL. Every
 * entry has an explicit TTL. The interface mirrors what a Redis-backed cache
 * would expose so Redis can be introduced later without touching call sites.
 */
export interface Clock {
  now(): number;
}

export const systemClock: Clock = { now: () => Date.now() };

export interface CacheEntryMeta {
  /** Age of the returned value in milliseconds (0 when freshly loaded). */
  ageMs: number;
  /** Whether the value came from cache (true) or was just loaded (false). */
  hit: boolean;
}

interface StoredEntry<T> {
  value: T;
  storedAt: number;
  expiresAt: number;
}

export interface TtlCache {
  get<T>(key: string): { value: T; ageMs: number } | undefined;
  set<T>(key: string, value: T, ttlMs: number): void;
  delete(key: string): void;
  clear(): void;
  /**
   * Return the cached value or load it via `loader`, caching for `ttlMs`.
   * De-duplicates concurrent loads for the same key (single-flight).
   */
  getOrLoad<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
  ): Promise<{ value: T; meta: CacheEntryMeta }>;
}

export class MemoryTtlCache implements TtlCache {
  private readonly store = new Map<string, StoredEntry<unknown>>();
  private readonly inflight = new Map<string, Promise<unknown>>();

  constructor(private readonly clock: Clock = systemClock) {}

  get<T>(key: string): { value: T; ageMs: number } | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    const now = this.clock.now();
    if (entry.expiresAt <= now) {
      this.store.delete(key);
      return undefined;
    }
    return { value: entry.value as T, ageMs: now - entry.storedAt };
  }

  set<T>(key: string, value: T, ttlMs: number): void {
    const now = this.clock.now();
    this.store.set(key, { value, storedAt: now, expiresAt: now + ttlMs });
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
    this.inflight.clear();
  }

  async getOrLoad<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
  ): Promise<{ value: T; meta: CacheEntryMeta }> {
    const cached = this.get<T>(key);
    if (cached) {
      return { value: cached.value, meta: { ageMs: cached.ageMs, hit: true } };
    }

    // Single-flight: coalesce concurrent loads of the same key.
    const existing = this.inflight.get(key);
    if (existing) {
      const value = (await existing) as T;
      return { value, meta: { ageMs: 0, hit: false } };
    }

    const promise = loader()
      .then((value) => {
        this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        this.inflight.delete(key);
      });
    this.inflight.set(key, promise);

    const value = (await promise) as T;
    return { value, meta: { ageMs: 0, hit: false } };
  }
}
