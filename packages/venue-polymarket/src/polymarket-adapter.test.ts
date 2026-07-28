import { describe, expect, it } from "vitest";
import type { SocketFactory, SocketHandlers } from "@app/venue-core";
import type { FetchLike, HttpResponse } from "./http";
import { PolymarketAdapter } from "./polymarket-adapter";
import { describeVenueAdapterContract } from "@app/venue-core";

const MARKET = {
  id: "12345",
  question: "Will X happen?",
  slug: "will-x-happen",
  outcomes: '["Yes","No"]',
  outcomePrices: '["0.6","0.4"]',
  clobTokenIds: '["111","222"]',
  volume: "50000",
  liquidity: "12000",
  active: true,
  closed: false,
  category: "crypto",
};

const BOOK = {
  market: "cond1",
  asset_id: "111",
  timestamp: "1700000000000",
  bids: [{ price: "0.59", size: "100" }],
  asks: [{ price: "0.61", size: "50" }],
};

const POSITIONS = [
  {
    asset: "111",
    conditionId: "cond1",
    size: "100",
    avgPrice: "0.4",
    curPrice: "0.6",
    currentValue: "60",
    cashPnl: "20",
    title: "Will X happen?",
    outcome: "Yes",
  },
];

function jsonResponse(payload: unknown): HttpResponse {
  return {
    ok: true,
    status: 200,
    json: async () => payload,
    text: async () => JSON.stringify(payload),
  };
}

function makeFetch(): FetchLike & { calls: string[] } {
  const calls: string[] = [];
  const impl = (async (url: string) => {
    calls.push(url);
    if (url.includes("/positions")) return jsonResponse(POSITIONS);
    if (/\/markets\/[^?]+/.test(url)) return jsonResponse(MARKET);
    if (url.includes("/markets")) return jsonResponse([MARKET]);
    if (url.includes("/book")) return jsonResponse(BOOK);
    return { ok: false, status: 404, json: async () => ({}), text: async () => "" };
  }) as FetchLike & { calls: string[] };
  impl.calls = calls;
  return impl;
}

const CONFIG = {
  clobUrl: "https://clob.test",
  gammaUrl: "https://gamma.test",
  wsUrl: "wss://ws.test/ws",
};

/** A controllable fake socket for stream tests. */
function fakeSocketHarness() {
  let handlers: SocketHandlers | undefined;
  const sent: string[] = [];
  const factory: SocketFactory = (h) => {
    handlers = h;
    return { send: (d) => sent.push(d), close: () => {} };
  };
  return {
    factory,
    sent,
    open: () => handlers?.onOpen(),
    message: (data: string) => handlers?.onMessage(data),
  };
}

describe("PolymarketAdapter — live market data", () => {
  it("searchMarkets returns normalized Polymarket summaries", async () => {
    const adapter = new PolymarketAdapter(CONFIG, { fetch: makeFetch(), socketFactory: () => ({ send: () => {}, close: () => {} }) });
    const markets = await adapter.searchMarkets({});
    expect(markets).toHaveLength(1);
    expect(markets[0]!.venue).toBe("POLYMARKET");
    expect(markets[0]!.outcomes[0]).toEqual({ outcomeId: "111", label: "Yes", price: "0.6" });
    expect(markets[0]!.meta.cacheAgeMs).toBe(0);
  });

  it("caches search results within the TTL (single upstream fetch)", async () => {
    const fetchImpl = makeFetch();
    const adapter = new PolymarketAdapter(CONFIG, { fetch: fetchImpl });
    await adapter.searchMarkets({});
    await adapter.searchMarkets({});
    const marketListCalls = fetchImpl.calls.filter((u) => u.includes("/markets")).length;
    expect(marketListCalls).toBe(1);
  });

  it("applies a client-side text filter over cached results", async () => {
    const adapter = new PolymarketAdapter(CONFIG, { fetch: makeFetch() });
    expect(await adapter.searchMarkets({ query: "will x" })).toHaveLength(1);
    expect(await adapter.searchMarkets({ query: "nonexistent" })).toHaveLength(0);
  });

  it("fetches a live order book by token id, sorted", async () => {
    const adapter = new PolymarketAdapter(CONFIG, { fetch: makeFetch() });
    const book = await adapter.getOrderBook("12345", "111");
    expect(book.bids[0]!.price).toBe("0.59");
    expect(book.asks[0]!.price).toBe("0.61");
    expect(book.outcomeId).toBe("111");
  });

  it("reads an address-based portfolio from the data API", async () => {
    const adapter = new PolymarketAdapter(
      { ...CONFIG, dataApiUrl: "https://data.test" },
      { fetch: makeFetch() },
    );
    const account = {
      id: "a",
      userId: "u",
      venue: "POLYMARKET" as const,
      displayName: "Main",
      publicAccountIdentifier: "0xabc",
      walletAddress: "0xabc",
      connectionStatus: "CONNECTED" as const,
    };
    const portfolio = await adapter.getPortfolio(account);
    expect(portfolio.equity).toBe("60");
    expect(portfolio.positions).toHaveLength(1);
    expect(portfolio.positions[0]!.quantity).toBe("100");
    expect(portfolio.positions[0]!.unrealizedPnl).toBe("20");
    expect(portfolio.meta.sourceVenue).toBe("POLYMARKET");
  });

  it("rejects trading operations until the trading milestones", async () => {
    const adapter = new PolymarketAdapter(CONFIG, { fetch: makeFetch() });
    const account = {
      id: "a",
      userId: "u",
      venue: "POLYMARKET" as const,
      displayName: "d",
      publicAccountIdentifier: "0x",
      connectionStatus: "CONNECTED" as const,
    };
    await expect(
      adapter.prepareOrder(account, {} as never),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_OPERATION" });
  });

  it("streams market events and re-subscribes on connect", async () => {
    const harness = fakeSocketHarness();
    const adapter = new PolymarketAdapter(CONFIG, {
      fetch: makeFetch(),
      socketFactory: harness.factory,
    });
    const received: string[] = [];
    const unsubscribe = await adapter.streamPublicMarket(
      [{ externalMarketId: "cond1", outcomeId: "111" }],
      async (event) => {
        received.push(event.type);
      },
    );

    harness.open();
    expect(harness.sent.some((s) => s.includes("assets_ids"))).toBe(true);

    harness.message(
      JSON.stringify([
        { event_type: "price_change", asset_id: "111", market: "cond1", price: "0.7" },
      ]),
    );
    expect(received).toContain("PRICE");

    await unsubscribe();
  });
});

// Market-data adapters do not implement order prep yet (Milestones 5–6).
describeVenueAdapterContract(
  { describe, it, expect: expect as never },
  () => new PolymarketAdapter(CONFIG, { fetch: makeFetch(), socketFactory: () => ({ send: () => {}, close: () => {} }) }),
  { supportsOrderPrep: false },
);
