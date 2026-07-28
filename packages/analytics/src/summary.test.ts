import { describe, expect, it } from "vitest";
import { entryPriceBucket, summarize, summarizeBy } from "./summary";
import type { TradeResult } from "./types";

function trade(overrides: Partial<TradeResult> & { id: string }): TradeResult {
  return {
    realizedPnl: "0",
    fee: "0",
    entryPrice: "0.5",
    openedAt: "2026-07-01T00:00:00.000Z",
    closedAt: "2026-07-01T01:00:00.000Z",
    ...overrides,
  };
}

describe("summarize", () => {
  it("handles an empty set", () => {
    const s = summarize([]);
    expect(s.tradeCount).toBe(0);
    expect(s.realizedPnl).toBe("0");
    expect(s.winRatePercent).toBe("0");
    expect(s.profitFactor).toBeNull();
  });

  it("computes core metrics with decimal precision", () => {
    const trades = [
      trade({ id: "1", realizedPnl: "100", fee: "2", deployed: "200" }),
      trade({ id: "2", realizedPnl: "-40", fee: "1", deployed: "100" }),
      trade({ id: "3", realizedPnl: "60", fee: "1.5", deployed: "150" }),
      trade({ id: "4", realizedPnl: "0", fee: "0.5", deployed: "50" }),
    ];
    const s = summarize(trades);
    expect(s.tradeCount).toBe(4);
    expect(s.wins).toBe(2);
    expect(s.losses).toBe(1);
    expect(s.breakevens).toBe(1);
    expect(s.realizedPnl).toBe("120"); // 100 - 40 + 60 + 0
    expect(s.feesPaid).toBe("5"); // 2 + 1 + 1.5 + 0.5
    expect(s.winRatePercent).toBe("50"); // 2/4 * 100
    expect(s.averageWinner).toBe("80"); // (100+60)/2
    expect(s.averageLoser).toBe("40"); // 40/1
    expect(s.profitFactor).toBe("4"); // 160 gross profit / 40 gross loss
    expect(s.largestWin).toBe("100");
    expect(s.largestLoss).toBe("-40");
    expect(s.returnOnDeployedPercent).toBe("24"); // 120 / 500 * 100
  });

  it("avoids floating point error in pnl summation", () => {
    const trades = [
      trade({ id: "1", realizedPnl: "0.1" }),
      trade({ id: "2", realizedPnl: "0.2" }),
    ];
    expect(summarize(trades).realizedPnl).toBe("0.3");
  });

  it("returns null profit factor when there are no losses", () => {
    const s = summarize([trade({ id: "1", realizedPnl: "50" })]);
    expect(s.profitFactor).toBeNull();
  });

  it("tracks streaks (ordered by closedAt)", () => {
    const trades = [
      trade({ id: "1", realizedPnl: "10", closedAt: "2026-07-01T01:00:00Z" }),
      trade({ id: "2", realizedPnl: "10", closedAt: "2026-07-01T02:00:00Z" }),
      trade({ id: "3", realizedPnl: "-5", closedAt: "2026-07-01T03:00:00Z" }),
      trade({ id: "4", realizedPnl: "-5", closedAt: "2026-07-01T04:00:00Z" }),
      trade({ id: "5", realizedPnl: "-5", closedAt: "2026-07-01T05:00:00Z" }),
    ];
    const s = summarize(trades);
    expect(s.bestWinStreak).toBe(2);
    expect(s.worstLossStreak).toBe(3);
    expect(s.currentStreak).toBe(-3); // ends on a 3-loss streak
  });

  it("computes max drawdown from the equity curve", () => {
    // Equity: +100 (peak 100) -> 60 (dd 40) -> 30 (dd 70) -> 130 (peak) -> 110 (dd 20)
    const trades = [
      trade({ id: "1", realizedPnl: "100", closedAt: "2026-07-01T01:00:00Z" }),
      trade({ id: "2", realizedPnl: "-40", closedAt: "2026-07-01T02:00:00Z" }),
      trade({ id: "3", realizedPnl: "-30", closedAt: "2026-07-01T03:00:00Z" }),
      trade({ id: "4", realizedPnl: "100", closedAt: "2026-07-01T04:00:00Z" }),
      trade({ id: "5", realizedPnl: "-20", closedAt: "2026-07-01T05:00:00Z" }),
    ];
    expect(summarize(trades).maxDrawdown).toBe("70");
  });

  it("computes holding time stats", () => {
    const trades = [
      trade({ id: "1", openedAt: "2026-07-01T00:00:00Z", closedAt: "2026-07-01T00:00:10Z" }),
      trade({ id: "2", openedAt: "2026-07-01T00:00:00Z", closedAt: "2026-07-01T00:00:30Z" }),
      trade({ id: "3", openedAt: "2026-07-01T00:00:00Z", closedAt: "2026-07-01T00:00:50Z" }),
    ];
    const s = summarize(trades);
    expect(s.medianHoldingSeconds).toBe(30);
    expect(s.averageHoldingSeconds).toBe(30); // (10+30+50)/3
  });
});

describe("summarizeBy", () => {
  it("groups and summarizes by category", () => {
    const trades = [
      trade({ id: "1", realizedPnl: "10", category: "crypto" }),
      trade({ id: "2", realizedPnl: "-5", category: "crypto" }),
      trade({ id: "3", realizedPnl: "20", category: "politics" }),
    ];
    const groups = summarizeBy(trades, (t) => t.category);
    expect(groups.map((g) => g.key)).toEqual(["crypto", "politics"]);
    expect(groups[0]!.summary.realizedPnl).toBe("5");
    expect(groups[1]!.summary.realizedPnl).toBe("20");
  });
});

describe("entryPriceBucket", () => {
  it("buckets entry prices into 0.1 ranges", () => {
    expect(entryPriceBucket("0.05")).toBe("0-0.1");
    expect(entryPriceBucket("0.55")).toBe("0.5-0.6");
    expect(entryPriceBucket("0.9")).toBe("0.8-0.9");
    expect(entryPriceBucket("1")).toBe("0.9-1");
  });
});
