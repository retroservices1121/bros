import type { LinkedVenueAccount, UnifiedOrderIntent, VenueAdapter } from "@app/domain";

/**
 * Shared adapter contract test suite (README 30). Every adapter must pass this
 * suite: `describeVenueAdapterContract(() => new MyAdapter())`.
 *
 * The vitest primitives are injected so this module has no hard dependency on
 * a test runner at build time.
 */
export interface ContractTestPrimitives {
  describe: (name: string, fn: () => void) => void;
  it: (name: string, fn: () => Promise<void> | void) => void;
  expect: (actual: unknown) => {
    toBe(expected: unknown): void;
    toBeDefined(): void;
    toBeGreaterThan(n: number): void;
    toContain(v: unknown): void;
  };
}

export interface ContractOptions {
  /**
   * Whether the adapter implements order preparation/signing yet. Market-data
   * adapters (e.g. Polymarket before the trading milestones) set this false so
   * only the market-data contract runs.
   */
  supportsOrderPrep?: boolean;
}

export function describeVenueAdapterContract(
  primitives: ContractTestPrimitives,
  adapterFactory: () => VenueAdapter,
  options: ContractOptions = {},
): void {
  const { describe, it, expect } = primitives;
  const supportsOrderPrep = options.supportsOrderPrep !== false;

  describe("VenueAdapter contract", () => {
    it("declares capabilities", () => {
      const caps = adapterFactory().getCapabilities();
      expect(typeof caps.marketDiscovery).toBe("boolean");
      expect(typeof caps.walletSignatureRequired).toBe("boolean");
    });

    it("searchMarkets returns normalized summaries tagged with its venue", async () => {
      const adapter = adapterFactory();
      const markets = await adapter.searchMarkets({});
      expect(markets.length).toBeGreaterThan(0);
      const first = markets[0];
      expect(first).toBeDefined();
      expect(first!.venue).toBe(adapter.venue);
      expect(first!.meta.sourceVenue).toBe(adapter.venue);
    });

    if (!supportsOrderPrep) return;

    it("prepareOrder produces a fingerprint that verifySignedOrder round-trips", async () => {
      const adapter = adapterFactory();
      const markets = await adapter.searchMarkets({});
      const market = markets[0]!;
      const account = mockAccount(adapter.venue);
      const intent = mockIntent(adapter.venue, market.externalMarketId);
      const prepared = await adapter.prepareOrder(account, intent);
      expect(prepared.orderFingerprint).toBeDefined();
      const verified = await adapter.verifySignedOrder(prepared, {
        signature: "0xsig",
        signerAddress: "0xabc",
        chainId: 137,
      });
      expect(verified.orderFingerprint).toBe(prepared.orderFingerprint);
    });
  });

  function mockAccount(venue: VenueAdapter["venue"]): LinkedVenueAccount {
    return {
      id: "acct-1",
      userId: "user-1",
      venue,
      displayName: "Test",
      publicAccountIdentifier: "0xpublic",
      connectionStatus: "CONNECTED",
    };
  }

  function mockIntent(venue: VenueAdapter["venue"], marketId: string): UnifiedOrderIntent {
    return {
      id: "intent-1",
      userId: "user-1",
      venue,
      venueAccountId: "acct-1",
      instrumentType: "PREDICTION_BINARY",
      externalMarketId: marketId,
      externalOutcomeId: "yes",
      side: "BUY",
      orderType: "LIMIT",
      amountType: "USD",
      amount: "10",
      limitPrice: "0.5",
      expiresAt: "2030-01-01T00:00:00.000Z",
      source: "WEB",
      idempotencyKey: "idem-1",
    };
  }
}
