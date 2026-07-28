import { describe, expect, it } from "vitest";
import { buildPredictionReview } from "./calculator";
import { OrderFlowError } from "./errors";
import type { DraftInput } from "./types";

const base: DraftInput = {
  venueAccountId: "va1",
  venue: "POLYMARKET",
  instrumentType: "PREDICTION_BINARY",
  externalMarketId: "m1",
  externalOutcomeId: "yes",
  side: "BUY",
  orderType: "LIMIT",
  amountType: "USD",
  amount: "40",
  source: "WEB",
  marketTitle: "Will X happen?",
  outcomeLabel: "Yes",
};

describe("buildPredictionReview", () => {
  it("computes shares, max loss and payout for a USD BUY", () => {
    const r = buildPredictionReview(base, "0.4");
    expect(r.estimatedShares).toBe("100"); // 40 / 0.4
    expect(r.maxLoss).toBe("40"); // cost
    expect(r.potentialPayout).toBe("100"); // $1 per share
    expect(r.potentialProfit).toBe("60"); // 100 - 40
  });

  it("supports SHARES sizing", () => {
    const r = buildPredictionReview({ ...base, amountType: "SHARES", amount: "100" }, "0.4");
    expect(r.amountUsd).toBe("40");
    expect(r.estimatedShares).toBe("100");
  });

  it("rejects an out-of-range price", () => {
    expect(() => buildPredictionReview(base, "1.5")).toThrow(OrderFlowError);
    expect(() => buildPredictionReview(base, "0")).toThrow(OrderFlowError);
  });
});
