import { describe, expect, it } from "vitest";
import { MockVenueAdapter } from "./mock-adapter";
import { VenueAdapterRegistry } from "./registry";
import { describeVenueAdapterContract } from "./contract";

const fixedNow = () => new Date("2026-01-01T00:00:00.000Z");

describe("MockVenueAdapter", () => {
  it("routes through the registry by venue", () => {
    const registry = new VenueAdapterRegistry();
    const adapter = new MockVenueAdapter({ now: fixedNow });
    registry.register(adapter);
    expect(registry.get("POLYMARKET")).toBe(adapter);
    expect(registry.has("POLYMARKET_PERPS")).toBe(false);
  });

  it("throws MARKET_NOT_FOUND for unknown markets", async () => {
    const adapter = new MockVenueAdapter({ now: fixedNow });
    await expect(adapter.getMarket("does-not-exist")).rejects.toMatchObject({
      code: "MARKET_NOT_FOUND",
    });
  });

  it("rejects an unsigned order at verification", async () => {
    const adapter = new MockVenueAdapter({ now: fixedNow });
    const account = {
      id: "a",
      userId: "u",
      venue: "POLYMARKET" as const,
      displayName: "d",
      publicAccountIdentifier: "0xpub",
      connectionStatus: "CONNECTED" as const,
    };
    const intent = {
      id: "i",
      userId: "u",
      venue: "POLYMARKET" as const,
      venueAccountId: "a",
      instrumentType: "PREDICTION_BINARY" as const,
      externalMarketId: "mock-btc-100k",
      externalOutcomeId: "yes",
      side: "BUY" as const,
      orderType: "LIMIT" as const,
      amountType: "USD" as const,
      amount: "10",
      limitPrice: "0.6",
      expiresAt: "2030-01-01T00:00:00.000Z",
      source: "WEB" as const,
      idempotencyKey: "k",
    };
    const prepared = await adapter.prepareOrder(account, intent);
    await expect(adapter.verifySignedOrder(prepared, {})).rejects.toMatchObject({
      code: "INVALID_SIGNATURE",
    });
  });
});

// Run the shared adapter contract suite against the mock.
describeVenueAdapterContract({ describe, it, expect: expect as never }, () => new MockVenueAdapter({ now: fixedNow }));
