import { describe, expect, it } from "vitest";
import { buildSubscribeFrame, parseMarketMessage } from "./market-stream";

const NOW = "2026-07-01T00:00:00.000Z";

describe("market stream framing", () => {
  it("builds a market subscribe frame from asset ids", () => {
    const frame = JSON.parse(buildSubscribeFrame(["111", "222"]));
    expect(frame).toEqual({ assets_ids: ["111", "222"], type: "market" });
  });

  it("parses a book frame into a BOOK event", () => {
    const events = parseMarketMessage(
      JSON.stringify([
        {
          event_type: "book",
          asset_id: "111",
          market: "cond1",
          timestamp: "123",
          bids: [{ price: "0.5", size: "100" }],
          asks: [{ price: "0.51", size: "80" }],
        },
      ]),
      NOW,
    );
    expect(events).toHaveLength(1);
    const event = events[0]!;
    expect(event.type).toBe("BOOK");
    if (event.type === "BOOK") {
      expect(event.externalMarketId).toBe("cond1");
      expect(event.book.bids[0]).toEqual({ price: "0.5", size: "100" });
    }
  });

  it("parses a price_change frame into a PRICE event", () => {
    const events = parseMarketMessage(
      JSON.stringify({
        event_type: "price_change",
        asset_id: "111",
        market: "cond1",
        price: "0.63",
        timestamp: "456",
      }),
      NOW,
    );
    expect(events).toHaveLength(1);
    const event = events[0]!;
    expect(event.type).toBe("PRICE");
    if (event.type === "PRICE") {
      expect(event.price).toBe("0.63");
      expect(event.outcomeId).toBe("111");
    }
  });

  it("ignores malformed payloads and unknown event types", () => {
    expect(parseMarketMessage("not json", NOW)).toEqual([]);
    expect(parseMarketMessage(JSON.stringify({ event_type: "noop", market: "m" }), NOW)).toEqual([]);
  });
});
