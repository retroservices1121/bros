import { describe, expect, it } from "vitest";
import { evaluateRisk } from "./evaluate";
import type { RiskContext, UserRiskPolicy } from "./types";

const NOW = "2026-07-01T00:00:00.000Z";

function ctx(overrides: Partial<RiskContext["order"]> = {}, account: RiskContext["account"] = {}): RiskContext {
  return {
    order: {
      instrumentType: "PREDICTION_BINARY",
      side: "BUY",
      amountUsd: "100",
      marketId: "m1",
      ...overrides,
    },
    account,
    liveDataTimestamp: NOW,
  };
}

const blockPolicy = (p: Partial<UserRiskPolicy>): UserRiskPolicy => ({ blockOnViolation: true, ...p });

describe("evaluateRisk — max order size (boundary)", () => {
  it("ALLOWs exactly at the limit", () => {
    const d = evaluateRisk(blockPolicy({ maxOrderUsd: "100" }), ctx({ amountUsd: "100" }), NOW);
    expect(d.decision).toBe("ALLOW");
  });

  it("BLOCKs just over the limit", () => {
    const d = evaluateRisk(blockPolicy({ maxOrderUsd: "100" }), ctx({ amountUsd: "100.01" }), NOW);
    expect(d.decision).toBe("BLOCK");
    expect(d.checks.find((c) => c.name === "max_order_usd")?.status).toBe("FAIL");
  });

  it("WARNs (not BLOCK) over the limit when blockOnViolation is false", () => {
    const d = evaluateRisk(
      { blockOnViolation: false, maxOrderUsd: "100" },
      ctx({ amountUsd: "150" }),
      NOW,
    );
    expect(d.decision).toBe("WARN");
  });
});

describe("evaluateRisk — allocation percent", () => {
  it("uses available balance; boundary is ALLOW", () => {
    const d = evaluateRisk(
      blockPolicy({ maxPortfolioAllocationPercent: "10" }),
      ctx({ amountUsd: "100" }, { availableBalanceUsd: "1000" }),
      NOW,
    );
    expect(d.decision).toBe("ALLOW"); // 100/1000 = 10%
  });
  it("BLOCKs above the allocation limit", () => {
    const d = evaluateRisk(
      blockPolicy({ maxPortfolioAllocationPercent: "10" }),
      ctx({ amountUsd: "101" }, { availableBalanceUsd: "1000" }),
      NOW,
    );
    expect(d.decision).toBe("BLOCK");
  });
});

describe("evaluateRisk — exposure aggregation", () => {
  it("adds existing market exposure to the order", () => {
    const d = evaluateRisk(
      blockPolicy({ maxMarketExposureUsd: "500" }),
      ctx({ amountUsd: "100" }, { marketExposureUsd: "450" }),
      NOW,
    );
    expect(d.decision).toBe("BLOCK"); // 450 + 100 = 550 > 500
  });
});

describe("evaluateRisk — perps", () => {
  it("BLOCKs over max leverage", () => {
    const d = evaluateRisk(
      blockPolicy({ maxLeverage: "5" }),
      ctx({ instrumentType: "PERPETUAL", side: "LONG", leverage: "10" }),
      NOW,
    );
    expect(d.decision).toBe("BLOCK");
  });
  it("requires a stop-loss when configured", () => {
    const d = evaluateRisk(
      blockPolicy({ requireStopLossForPerps: true }),
      ctx({ instrumentType: "PERPETUAL", side: "LONG", hasStopLoss: false }),
      NOW,
    );
    expect(d.decision).toBe("BLOCK");
    const ok = evaluateRisk(
      blockPolicy({ requireStopLossForPerps: true }),
      ctx({ instrumentType: "PERPETUAL", side: "LONG", hasStopLoss: true }),
      NOW,
    );
    expect(ok.decision).toBe("ALLOW");
  });
});

describe("evaluateRisk — daily loss", () => {
  it("BLOCKs when today's realized loss exceeds the cap", () => {
    const d = evaluateRisk(
      blockPolicy({ maxDailyLossUsd: "200" }),
      ctx({}, { dailyRealizedPnlUsd: "-250" }),
      NOW,
    );
    expect(d.decision).toBe("BLOCK");
  });
  it("ignores positive daily P&L", () => {
    const d = evaluateRisk(
      blockPolicy({ maxDailyLossUsd: "200" }),
      ctx({}, { dailyRealizedPnlUsd: "300" }),
      NOW,
    );
    expect(d.decision).toBe("ALLOW");
  });
});

describe("evaluateRisk — soft warnings", () => {
  it("WARNs on wide spread and low liquidity without a hard violation", () => {
    const d = evaluateRisk(
      blockPolicy({}),
      ctx({ spread: "0.08", liquidity: "100" }),
      NOW,
    );
    expect(d.decision).toBe("WARN");
    expect(d.checks.some((c) => c.name === "wide_spread")).toBe(true);
    expect(d.checks.some((c) => c.name === "low_liquidity")).toBe(true);
  });

  it("ALLOWs a clean order and carries the live-data timestamp", () => {
    const d = evaluateRisk(blockPolicy({ maxOrderUsd: "1000" }), ctx({ amountUsd: "50" }), NOW);
    expect(d.decision).toBe("ALLOW");
    expect(d.liveDataTimestamp).toBe(NOW);
  });
});
