import { describe, expect, it } from "vitest";
import { clobBookSchema, gammaMarketSchema, mapClobBook, mapGammaSummary } from "./mappers";

const NOW = "2026-07-01T00:00:00.000Z";

describe("Gamma market mapping", () => {
  it("parses JSON-encoded outcome/price/token arrays into normalized outcomes", () => {
    const raw = gammaMarketSchema.parse({
      id: 12345,
      question: "Will X happen?",
      slug: "will-x-happen",
      outcomes: '["Yes","No"]',
      outcomePrices: '["0.6","0.4"]',
      clobTokenIds: '["111","222"]',
      volume: "50000",
      liquidity: 12000,
      endDate: "2026-12-31T00:00:00Z",
      active: true,
      closed: false,
      category: "crypto",
      events: [{ id: "ev1", title: "Event" }],
    });
    const summary = mapGammaSummary(raw, NOW);

    expect(summary.venue).toBe("POLYMARKET");
    expect(summary.externalMarketId).toBe("12345");
    expect(summary.instrumentType).toBe("PREDICTION_BINARY");
    expect(summary.outcomes).toEqual([
      { outcomeId: "111", label: "Yes", price: "0.6" },
      { outcomeId: "222", label: "No", price: "0.4" },
    ]);
    expect(summary.volume).toBe("50000");
    expect(summary.liquidity).toBe("12000");
    expect(summary.category).toBe("crypto");
    expect(summary.canonicalUrl).toContain("will-x-happen");
    expect(summary.meta.sourceVenue).toBe("POLYMARKET");
    // Event id AND title are both needed to group a multi-outcome race.
    expect(summary.externalEventId).toBe("ev1");
    expect(summary.externalEventTitle).toBe("Event");
  });

  it("omits the event title when the venue does not supply one", () => {
    const raw = gammaMarketSchema.parse({
      id: "m3",
      question: "Standalone?",
      outcomes: '["Yes","No"]',
      outcomePrices: '["0.5","0.5"]',
      clobTokenIds: '["1","2"]',
      active: true,
    });
    const summary = mapGammaSummary(raw, NOW);
    expect(summary.externalEventId).toBeUndefined();
    expect(summary.externalEventTitle).toBeUndefined();
  });

  it("marks closed markets as CLOSED and multi-outcome markets accordingly", () => {
    const raw = gammaMarketSchema.parse({
      id: "m2",
      question: "Who wins?",
      outcomes: '["A","B","C"]',
      outcomePrices: '["0.3","0.3","0.4"]',
      clobTokenIds: '["1","2","3"]',
      active: false,
      closed: true,
    });
    const summary = mapGammaSummary(raw, NOW);
    expect(summary.status).toBe("CLOSED");
    expect(summary.instrumentType).toBe("PREDICTION_MULTI_OUTCOME");
  });

  it("tolerates missing/garbage array fields", () => {
    const raw = gammaMarketSchema.parse({ id: "m3", question: "?", outcomes: "not-json" });
    const summary = mapGammaSummary(raw, NOW);
    expect(summary.outcomes).toEqual([]);
  });
});

describe("CLOB order book mapping", () => {
  it("sorts bids descending, asks ascending, and drops invalid levels", () => {
    const raw = clobBookSchema.parse({
      market: "cond1",
      asset_id: "111",
      timestamp: "1700000000000",
      bids: [
        { price: "0.58", size: "200" },
        { price: "0.59", size: "100" },
        { price: "bad", size: "1" },
      ],
      asks: [
        { price: "0.62", size: "10" },
        { price: "0.61", size: "50" },
      ],
    });
    const book = mapClobBook(raw, NOW, "cond1", "111");
    expect(book.bids.map((b) => b.price)).toEqual(["0.59", "0.58"]);
    expect(book.asks.map((a) => a.price)).toEqual(["0.61", "0.62"]);
    expect(book.outcomeId).toBe("111");
    expect(book.meta.sourceTimestamp).toBe("1700000000000");
  });
});
