import { describe, expect, it, vi } from "vitest";
import { MemoryTtlCache, type Clock } from "./cache";

function mutableClock(start = 0): Clock & { advance(ms: number): void } {
  let t = start;
  return { now: () => t, advance: (ms) => (t += ms) };
}

describe("MemoryTtlCache", () => {
  it("returns a fresh value and reports increasing age", () => {
    const clock = mutableClock(1000);
    const cache = new MemoryTtlCache(clock);
    cache.set("k", 42, 5000);
    expect(cache.get<number>("k")).toEqual({ value: 42, ageMs: 0 });
    clock.advance(1500);
    expect(cache.get<number>("k")).toEqual({ value: 42, ageMs: 1500 });
  });

  it("expires entries after the TTL", () => {
    const clock = mutableClock(0);
    const cache = new MemoryTtlCache(clock);
    cache.set("k", "v", 1000);
    clock.advance(1001);
    expect(cache.get("k")).toBeUndefined();
  });

  it("getOrLoad loads on miss and serves cache on hit", async () => {
    const clock = mutableClock(0);
    const cache = new MemoryTtlCache(clock);
    const loader = vi.fn(async () => "loaded");

    const first = await cache.getOrLoad("k", 1000, loader);
    expect(first).toEqual({ value: "loaded", meta: { ageMs: 0, hit: false } });

    clock.advance(200);
    const second = await cache.getOrLoad("k", 1000, loader);
    expect(second.value).toBe("loaded");
    expect(second.meta).toEqual({ ageMs: 200, hit: true });
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("single-flights concurrent loads of the same key", async () => {
    const cache = new MemoryTtlCache(mutableClock(0));
    let calls = 0;
    const loader = async (): Promise<number> => {
      calls += 1;
      await Promise.resolve();
      return calls;
    };
    const [a, b] = await Promise.all([
      cache.getOrLoad("k", 1000, loader),
      cache.getOrLoad("k", 1000, loader),
    ]);
    expect(calls).toBe(1);
    expect(a.value).toBe(1);
    expect(b.value).toBe(1);
  });
});
