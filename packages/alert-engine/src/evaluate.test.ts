import { describe, expect, it } from "vitest";
import { dedupeKeyFor, evaluateCondition, isInCooldown, observationFromEvent } from "./evaluate";
import type { AlertDefinition, MarketObservation } from "./types";

const obs = (partial: Partial<MarketObservation>): MarketObservation => ({
  venue: "POLYMARKET",
  externalMarketId: "m1",
  at: "2026-07-01T00:00:00.000Z",
  ...partial,
});

describe("evaluateCondition", () => {
  it("PRICE_ABOVE fires at or above threshold", () => {
    expect(evaluateCondition("PRICE_ABOVE", "0.6", obs({ price: "0.61" })).fires).toBe(true);
    expect(evaluateCondition("PRICE_ABOVE", "0.6", obs({ price: "0.60" })).fires).toBe(true);
    expect(evaluateCondition("PRICE_ABOVE", "0.6", obs({ price: "0.59" })).fires).toBe(false);
  });

  it("PRICE_BELOW fires at or below threshold", () => {
    expect(evaluateCondition("PRICE_BELOW", "0.4", obs({ price: "0.39" })).fires).toBe(true);
    expect(evaluateCondition("PRICE_BELOW", "0.4", obs({ price: "0.41" })).fires).toBe(false);
  });

  it("does not fire when the metric is absent", () => {
    expect(evaluateCondition("PRICE_ABOVE", "0.6", obs({})).fires).toBe(false);
    expect(evaluateCondition("SPREAD_BELOW", "0.02", obs({})).fires).toBe(false);
  });

  it("SPREAD/VOLUME/LIQUIDITY comparisons", () => {
    expect(evaluateCondition("SPREAD_BELOW", "0.02", obs({ spread: "0.01" })).fires).toBe(true);
    expect(evaluateCondition("VOLUME_ABOVE", "10000", obs({ volume: "12000" })).fires).toBe(true);
    expect(evaluateCondition("LIQUIDITY_BELOW", "5000", obs({ liquidity: "4000" })).fires).toBe(true);
  });

  it("status alerts", () => {
    expect(evaluateCondition("MARKET_RESOLVED", "0", obs({ status: "RESOLVED" })).fires).toBe(true);
    expect(evaluateCondition("MARKET_RESOLVED", "0", obs({ status: "OPEN" })).fires).toBe(false);
    expect(evaluateCondition("MARKET_CLOSED", "0", obs({ status: "CLOSED" })).fires).toBe(true);
  });
});

describe("cooldown & dedupe key", () => {
  const base: AlertDefinition = {
    id: "a1",
    userId: "u1",
    venue: "POLYMARKET",
    externalMarketId: "m1",
    type: "PRICE_ABOVE",
    threshold: "0.6",
    cooldownSeconds: 60,
    isEnabled: true,
    channels: { web: true, discord: false, telegram: false },
  };

  it("is in cooldown within the window and out after it", () => {
    const t0 = new Date("2026-07-01T00:00:00.000Z");
    const alert = { ...base, lastTriggeredAt: t0 };
    expect(isInCooldown(alert, new Date(t0.getTime() + 30_000))).toBe(true);
    expect(isInCooldown(alert, new Date(t0.getTime() + 61_000))).toBe(false);
  });

  it("dedupe key is stable within a window and changes across windows", () => {
    const t0 = new Date("2026-07-01T00:00:00.000Z");
    const k1 = dedupeKeyFor(base, t0);
    const k2 = dedupeKeyFor(base, new Date(t0.getTime() + 30_000));
    const k3 = dedupeKeyFor(base, new Date(t0.getTime() + 61_000));
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
  });
});

describe("observationFromEvent", () => {
  it("derives spread from a book event", () => {
    const o = observationFromEvent({
      type: "BOOK",
      venue: "POLYMARKET",
      externalMarketId: "m1",
      outcomeId: "yes",
      book: {
        venue: "POLYMARKET",
        externalMarketId: "m1",
        outcomeId: "yes",
        bids: [{ price: "0.59", size: "10" }],
        asks: [{ price: "0.61", size: "10" }],
        meta: { sourceVenue: "POLYMARKET", receivedAt: "2026-07-01T00:00:00.000Z", cacheAgeMs: 0 },
      },
    });
    expect(o.spread).toBe("0.02");
    expect(o.externalOutcomeId).toBe("yes");
  });

  it("derives price from a price event", () => {
    const o = observationFromEvent({
      type: "PRICE",
      venue: "POLYMARKET",
      externalMarketId: "m1",
      outcomeId: "yes",
      price: "0.7",
      at: "2026-07-01T00:00:00.000Z",
    });
    expect(o.price).toBe("0.7");
  });
});
