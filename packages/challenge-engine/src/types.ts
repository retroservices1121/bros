import type { DecimalString } from "@app/domain";

/** README 19 — provider-configurable challenge rule set (store, do not assume). */
export interface ChallengeRuleSet {
  profitTarget: DecimalString;
  maxDailyLoss?: DecimalString;
  maxOverallDrawdown?: DecimalString;
  consistencyLimitPercent?: DecimalString;
  minimumTradingDays?: number;
  maximumCalendarDays?: number;
  drawdownMode?: "STATIC" | "TRAILING";
  consistencyFormula?: "BEST_DAY_OVER_TOTAL_PROFIT";
}

export interface ChallengeState {
  /** Net profit vs the starting balance. */
  currentProfit: DecimalString;
  /** Largest single profitable day. */
  bestProfitableDay: DecimalString;
  /** Sum of positive daily P&L (consistency denominator). */
  totalPositiveProfit: DecimalString;
  /** Today's P&L so far (negative = loss). */
  currentDayPnl: DecimalString;
  /** Current drawdown magnitude (>= 0). */
  currentDrawdown: DecimalString;
  tradingDaysCompleted: number;
  calendarDaysElapsed: number;
}

export type ChallengeStatus = "IN_PROGRESS" | "PASSED" | "FAILED";

export interface ChallengeSummary {
  status: ChallengeStatus;
  profitTargetProgressPercent: DecimalString;
  remainingToTarget: DecimalString;
  dailyLossRemaining?: DecimalString;
  drawdownRemaining?: DecimalString;
  consistencyPercent: DecimalString;
  consistencyWithinLimit?: boolean;
  tradingDaysRemaining?: number;
  calendarDaysRemaining?: number;
  reasons: string[];
}

export interface SafeSizeInput {
  currentChallengeProfit: DecimalString;
  bestProfitableDay: DecimalString;
  totalPositiveProfit: DecimalString;
  currentDayPnl: DecimalString;
  proposedStake: DecimalString;
  potentialProfit: DecimalString;
  potentialLoss: DecimalString;
  remainingDailyLoss: DecimalString;
  remainingDrawdown: DecimalString;
}

export type SafeSizeDecision = "ALLOW" | "WARN" | "BLOCK";

export interface SafeSizeResult {
  decision: SafeSizeDecision;
  maxSizeUnderLimits: DecimalString;
  projectedConsistencyAfterFullWin: DecimalString;
  projectedDailyLossAfterFullLoss: DecimalString;
  projectedDrawdownAfterFullLoss: DecimalString;
  reasons: string[];
}
