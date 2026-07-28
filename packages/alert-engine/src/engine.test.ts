import { describe, expect, it } from "vitest";
import { AlertEngine } from "./engine";
import {
  createInMemoryAlertQuery,
  createInMemoryAlertState,
  createRecordingNotifier,
} from "./testing";
import type { AlertDefinition, MarketObservation } from "./types";

function alert(overrides: Partial<AlertDefinition> = {}): AlertDefinition {
  return {
    id: "a1",
    userId: "u1",
    venue: "POLYMARKET",
    externalMarketId: "m1",
    externalOutcomeId: "yes",
    type: "PRICE_ABOVE",
    threshold: "0.6",
    cooldownSeconds: 60,
    isEnabled: true,
    channels: { web: true, discord: true, telegram: false },
    marketTitle: "Will X happen?",
    ...overrides,
  };
}

const obs = (price: string, at = "2026-07-01T00:00:00.000Z"): MarketObservation => ({
  venue: "POLYMARKET",
  externalMarketId: "m1",
  externalOutcomeId: "yes",
  price,
  at,
});

describe("AlertEngine", () => {
  it("fires once and routes to enabled channels only", async () => {
    const a = alert();
    const notifier = createRecordingNotifier();
    const engine = new AlertEngine({
      query: createInMemoryAlertQuery([a]),
      state: createInMemoryAlertState(),
      notifier,
      now: () => new Date("2026-07-01T00:00:00.000Z"),
    });

    const r = await engine.processObservation(obs("0.7"));
    expect(r.fired).toBe(1);
    expect(notifier.deliveries).toHaveLength(1);
    expect(notifier.deliveries[0]!.channels).toEqual(["WEB", "DISCORD"]);
    expect(notifier.deliveries[0]!.title).toBe("Will X happen?");
  });

  it("does not fire when the condition is not met", async () => {
    const notifier = createRecordingNotifier();
    const engine = new AlertEngine({
      query: createInMemoryAlertQuery([alert()]),
      state: createInMemoryAlertState(),
      notifier,
      now: () => new Date("2026-07-01T00:00:00.000Z"),
    });
    const r = await engine.processObservation(obs("0.5"));
    expect(r.fired).toBe(0);
    expect(notifier.deliveries).toHaveLength(0);
  });

  it("deduplicates repeated firings within the cooldown window", async () => {
    const a = alert();
    const state = createInMemoryAlertState();
    const notifier = createRecordingNotifier();
    const engine = new AlertEngine({
      query: createInMemoryAlertQuery([a]),
      state,
      notifier,
      now: () => new Date("2026-07-01T00:00:00.000Z"),
    });

    await engine.processObservation(obs("0.7"));
    // A second identical observation in the same window must not re-deliver.
    // (lastTriggeredAt was set on the def; also the dedupe key would collide.)
    a.lastTriggeredAt = undefined; // force past the cooldown guard to exercise dedupe
    const r2 = await engine.processObservation(obs("0.71"));
    expect(r2.deduped).toBe(1);
    expect(notifier.deliveries).toHaveLength(1);
  });

  it("does NOT duplicate across a worker restart (shared dedupe state)", async () => {
    const a = alert();
    const state = createInMemoryAlertState(); // survives the 'restart'
    const notifier = createRecordingNotifier();
    const now = () => new Date("2026-07-01T00:00:00.000Z");

    const engine1 = new AlertEngine({ query: createInMemoryAlertQuery([a]), state, notifier, now });
    await engine1.processObservation(obs("0.7"));

    // Simulate a restart: brand-new engine, fresh in-memory alert (lastTriggeredAt lost),
    // but the persisted dedupe store is the same.
    const freshAlert = alert();
    const engine2 = new AlertEngine({
      query: createInMemoryAlertQuery([freshAlert]),
      state,
      notifier,
      now,
    });
    const r = await engine2.processObservation(obs("0.72"));

    expect(r.deduped).toBe(1);
    expect(notifier.deliveries).toHaveLength(1); // still only one delivery total
  });

  it("fires again in a later cooldown window", async () => {
    const a = alert({ cooldownSeconds: 60 });
    const state = createInMemoryAlertState();
    const notifier = createRecordingNotifier();
    let current = new Date("2026-07-01T00:00:00.000Z");
    const engine = new AlertEngine({
      query: createInMemoryAlertQuery([a]),
      state,
      notifier,
      now: () => current,
    });

    await engine.processObservation(obs("0.7"));
    // Advance beyond the cooldown window → new dedupe bucket, cooldown cleared.
    current = new Date(current.getTime() + 120_000);
    const r = await engine.processObservation(obs("0.7", current.toISOString()));
    expect(r.fired).toBe(1);
    expect(notifier.deliveries).toHaveLength(2);
  });

  it("respects cooldown even if dedupe state were cleared", async () => {
    const a = alert({ lastTriggeredAt: new Date("2026-07-01T00:00:00.000Z") });
    const notifier = createRecordingNotifier();
    const engine = new AlertEngine({
      query: createInMemoryAlertQuery([a]),
      state: createInMemoryAlertState(),
      notifier,
      now: () => new Date("2026-07-01T00:00:30.000Z"), // 30s later, within 60s cooldown
    });
    const r = await engine.processObservation(obs("0.7"));
    expect(r.fired).toBe(0);
  });
});
