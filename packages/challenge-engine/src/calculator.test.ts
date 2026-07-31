import { describe, expect, it } from "vitest";
import { calculateSafeSize, challengeSummary, computeConsistency } from "./calculator";
import type { ChallengeRuleSet, ChallengeState, SafeSizeInput } from "./types";

const RULES: ChallengeRuleSet = {
  profitTarget: "1000",
  maxDailyLoss: "200",
  maxOverallDrawdown: "500",
  consistencyLimitPercent: "40",
  minimumTradingDays: 5,
  maximumCalendarDays: 30,
  drawdownMode: "STATIC",
  consistencyFormula: "BEST_DAY_OVER_TOTAL_PROFIT",
};

describe("computeConsistency", () => {
  it("uses best day / total positive profit * 100", () => {
    expect(computeConsistency("400", "1000")).toBe("40");
  });
  it("guards zero total positive profit", () => {
    expect(computeConsistency("100", "0")).toBe("0");
  });
});

describe("calculateSafeSize — boundaries", () => {
  const base: SafeSizeInput = {
    currentChallengeProfit: "600",
    bestProfitableDay: "200",
    totalPositiveProfit: "600",
    currentDayPnl: "0",
    proposedStake: "100",
    potentialProfit: "100",
    potentialLoss: "100",
    remainingDailyLoss: "200",
    remainingDrawdown: "500",
  };

  it("ALLOWs when the potential loss is within both budgets", () => {
    const r = calculateSafeSize(RULES, base);
    expect(r.decision).toBe("ALLOW");
  });

  it("ALLOWs exactly at the remaining daily-loss boundary", () => {
    const r = calculateSafeSize(RULES, { ...base, potentialLoss: "200", remainingDailyLoss: "200" });
    expect(r.decision).toBe("ALLOW");
  });

  it("BLOCKs just over the remaining daily-loss budget", () => {
    const r = calculateSafeSize(RULES, { ...base, potentialLoss: "201", remainingDailyLoss: "200" });
    expect(r.decision).toBe("BLOCK");
    expect(r.reasons.join(" ")).toMatch(/daily-loss/);
  });

  it("BLOCKs when the potential loss exceeds remaining drawdown", () => {
    const r = calculateSafeSize(RULES, { ...base, potentialLoss: "600", remainingDailyLoss: "1000", remainingDrawdown: "500" });
    expect(r.decision).toBe("BLOCK");
    expect(r.reasons.join(" ")).toMatch(/drawdown/);
  });

  it("computes projected full-loss daily loss and drawdown", () => {
    const r = calculateSafeSize(RULES, { ...base, currentDayPnl: "-50", potentialLoss: "100" });
    expect(r.projectedDailyLossAfterFullLoss).toBe("150"); // -50 - 100 = -150
    expect(r.projectedDrawdownAfterFullLoss).toBe("100");
  });

  it("WARNs when a full win would breach the consistency limit", () => {
    // best day becomes 0+500=500; total positive becomes 600+500=1100 -> 45.45% > 40
    const r = calculateSafeSize(RULES, {
      ...base,
      potentialProfit: "500",
      potentialLoss: "100",
    });
    expect(r.decision).toBe("WARN");
    expect(r.projectedConsistencyAfterFullWin).toBe("45.4545");
  });

  it("caps max size to the tighter budget", () => {
    // loss 100 per 100 stake; budget = min(200 daily, 150 drawdown) = 150 -> max 150
    const r = calculateSafeSize(RULES, {
      ...base,
      potentialLoss: "100",
      remainingDailyLoss: "200",
      remainingDrawdown: "150",
    });
    expect(r.maxSizeUnderLimits).toBe("150");
  });
});

describe("challengeSummary — status transitions", () => {
  const state: ChallengeState = {
    currentProfit: "600",
    bestProfitableDay: "200",
    totalPositiveProfit: "600",
    currentDayPnl: "0",
    currentDrawdown: "100",
    tradingDaysCompleted: 3,
    calendarDaysElapsed: 10,
  };

  it("reports IN_PROGRESS with progress metrics", () => {
    const s = challengeSummary(RULES, state);
    expect(s.status).toBe("IN_PROGRESS");
    expect(s.profitTargetProgressPercent).toBe("60"); // 600/1000
    expect(s.remainingToTarget).toBe("400");
    expect(s.dailyLossRemaining).toBe("200");
    expect(s.drawdownRemaining).toBe("400");
    expect(s.tradingDaysRemaining).toBe(2);
  });

  it("PASSES at the target with days and consistency met (boundary)", () => {
    const s = challengeSummary(RULES, {
      ...state,
      currentProfit: "1000",
      tradingDaysCompleted: 5,
      bestProfitableDay: "400",
      totalPositiveProfit: "1000", // 40% == limit -> within
    });
    expect(s.status).toBe("PASSED");
  });

  it("does not PASS if consistency exceeds the limit", () => {
    const s = challengeSummary(RULES, {
      ...state,
      currentProfit: "1000",
      tradingDaysCompleted: 5,
      bestProfitableDay: "410",
      totalPositiveProfit: "1000", // 41% > 40
    });
    expect(s.status).toBe("IN_PROGRESS");
    expect(s.consistencyWithinLimit).toBe(false);
  });

  it("does not PASS before minimum trading days", () => {
    const s = challengeSummary(RULES, { ...state, currentProfit: "1000", tradingDaysCompleted: 4 });
    expect(s.status).toBe("IN_PROGRESS");
  });

  it("FAILS when drawdown is breached (strictly over max)", () => {
    expect(challengeSummary(RULES, { ...state, currentDrawdown: "500" }).status).toBe("IN_PROGRESS"); // boundary ok
    expect(challengeSummary(RULES, { ...state, currentDrawdown: "501" }).status).toBe("FAILED");
  });

  it("FAILS on daily loss breach", () => {
    expect(challengeSummary(RULES, { ...state, currentDayPnl: "-201" }).status).toBe("FAILED");
  });

  it("FAILS when time expires under target", () => {
    const s = challengeSummary(RULES, { ...state, calendarDaysElapsed: 31, currentProfit: "600" });
    expect(s.status).toBe("FAILED");
  });
});
