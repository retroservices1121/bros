import {
  abs,
  add,
  compare,
  div,
  gt,
  gte,
  isPositive,
  isZero,
  lte,
  max as decMax,
  min as decMin,
  mul,
  roundTo,
  sub,
  type DecimalString,
} from "@app/domain";
import type {
  ChallengeRuleSet,
  ChallengeState,
  ChallengeSummary,
  SafeSizeInput,
  SafeSizeResult,
} from "./types";

/**
 * Consistency percentage (README 19):
 *   largest profitable day / total positive challenge profit * 100
 * Returns "0" when there is no positive profit yet.
 */
export function computeConsistency(
  bestProfitableDay: DecimalString,
  totalPositiveProfit: DecimalString,
): DecimalString {
  if (!isPositive(totalPositiveProfit)) return "0";
  return roundTo(mul(div(bestProfitableDay, totalPositiveProfit), "100"), 4);
}

/**
 * Deterministic safe-size calculator (README 19). All formulas decimal-safe and
 * covered by boundary tests. A loss that would breach the remaining daily-loss
 * or drawdown budget BLOCKs; a full win that would breach the consistency limit
 * WARNs.
 */
export function calculateSafeSize(
  rules: ChallengeRuleSet,
  input: SafeSizeInput,
): SafeSizeResult {
  const reasons: string[] = [];

  // Full-loss projections.
  const newDayPnl = sub(input.currentDayPnl, input.potentialLoss);
  const projectedDailyLossAfterFullLoss = compare(newDayPnl, "0") < 0 ? abs(newDayPnl) : "0";
  const projectedDrawdownAfterFullLoss = input.potentialLoss;

  // Full-win projection (consistency).
  const newBestDay = decMax(input.bestProfitableDay, add(input.currentDayPnl, input.potentialProfit));
  const newTotalPositive = add(input.totalPositiveProfit, input.potentialProfit);
  const projectedConsistencyAfterFullWin = computeConsistency(newBestDay, newTotalPositive);

  // Max stake that keeps the potential loss within the tighter remaining budget.
  const budget = decMin(input.remainingDailyLoss, input.remainingDrawdown);
  const maxSizeUnderLimits = computeMaxSize(input.proposedStake, input.potentialLoss, budget);

  // Hard blocks: a full loss must not breach either remaining budget.
  let decision: SafeSizeResult["decision"] = "ALLOW";
  if (gt(input.potentialLoss, input.remainingDailyLoss)) {
    decision = "BLOCK";
    reasons.push("Potential loss exceeds remaining daily-loss budget");
  }
  if (gt(input.potentialLoss, input.remainingDrawdown)) {
    decision = "BLOCK";
    reasons.push("Potential loss exceeds remaining drawdown budget");
  }

  // Consistency warning (does not block, but flags a payout risk).
  if (
    decision !== "BLOCK" &&
    rules.consistencyLimitPercent !== undefined &&
    gt(projectedConsistencyAfterFullWin, rules.consistencyLimitPercent)
  ) {
    decision = "WARN";
    reasons.push("A full win would push a single day above the consistency limit");
  }

  return {
    decision,
    maxSizeUnderLimits,
    projectedConsistencyAfterFullWin,
    projectedDailyLossAfterFullLoss,
    projectedDrawdownAfterFullLoss,
    reasons,
  };
}

function computeMaxSize(
  proposedStake: DecimalString,
  potentialLoss: DecimalString,
  budget: DecimalString,
): DecimalString {
  if (!isPositive(potentialLoss) || !isPositive(proposedStake)) return roundTo(proposedStake, 8);
  // loss scales linearly with stake: maxStake = proposedStake * budget / potentialLoss
  const scaled = mul(proposedStake, div(budget, potentialLoss));
  // Never suggest more than the proposed stake if it's already within budget.
  return roundTo(lte(potentialLoss, budget) ? decMax(proposedStake, scaled) : scaled, 8);
}

/** Challenge progress summary (README 19). */
export function challengeSummary(
  rules: ChallengeRuleSet,
  state: ChallengeState,
): ChallengeSummary {
  const reasons: string[] = [];

  const profitTargetProgressPercent = isPositive(rules.profitTarget)
    ? roundTo(mul(div(state.currentProfit, rules.profitTarget), "100"), 4)
    : "0";
  const remainingToTarget = sub(rules.profitTarget, state.currentProfit);

  const dailyLossMagnitude = compare(state.currentDayPnl, "0") < 0 ? abs(state.currentDayPnl) : "0";
  const dailyLossRemaining =
    rules.maxDailyLoss !== undefined ? sub(rules.maxDailyLoss, dailyLossMagnitude) : undefined;
  const drawdownRemaining =
    rules.maxOverallDrawdown !== undefined
      ? sub(rules.maxOverallDrawdown, state.currentDrawdown)
      : undefined;

  const consistencyPercent = computeConsistency(state.bestProfitableDay, state.totalPositiveProfit);
  const consistencyWithinLimit =
    rules.consistencyLimitPercent !== undefined
      ? lte(consistencyPercent, rules.consistencyLimitPercent)
      : undefined;

  const tradingDaysRemaining =
    rules.minimumTradingDays !== undefined
      ? Math.max(0, rules.minimumTradingDays - state.tradingDaysCompleted)
      : undefined;
  const calendarDaysRemaining =
    rules.maximumCalendarDays !== undefined
      ? Math.max(0, rules.maximumCalendarDays - state.calendarDaysElapsed)
      : undefined;

  const status = deriveStatus(rules, state, {
    consistencyPercent,
    dailyLossMagnitude,
    reasons,
  });

  return {
    status,
    profitTargetProgressPercent,
    remainingToTarget,
    ...(dailyLossRemaining !== undefined ? { dailyLossRemaining } : {}),
    ...(drawdownRemaining !== undefined ? { drawdownRemaining } : {}),
    consistencyPercent,
    ...(consistencyWithinLimit !== undefined ? { consistencyWithinLimit } : {}),
    ...(tradingDaysRemaining !== undefined ? { tradingDaysRemaining } : {}),
    ...(calendarDaysRemaining !== undefined ? { calendarDaysRemaining } : {}),
    reasons,
  };
}

function deriveStatus(
  rules: ChallengeRuleSet,
  state: ChallengeState,
  aux: { consistencyPercent: DecimalString; dailyLossMagnitude: DecimalString; reasons: string[] },
): ChallengeSummary["status"] {
  // Failure conditions (boundary = still OK; strictly over = fail).
  if (rules.maxOverallDrawdown !== undefined && gt(state.currentDrawdown, rules.maxOverallDrawdown)) {
    aux.reasons.push("Max overall drawdown breached");
    return "FAILED";
  }
  if (rules.maxDailyLoss !== undefined && gt(aux.dailyLossMagnitude, rules.maxDailyLoss)) {
    aux.reasons.push("Max daily loss breached");
    return "FAILED";
  }
  if (
    rules.maximumCalendarDays !== undefined &&
    state.calendarDaysElapsed > rules.maximumCalendarDays &&
    compare(state.currentProfit, rules.profitTarget) < 0
  ) {
    aux.reasons.push("Time expired before hitting the profit target");
    return "FAILED";
  }

  // Pass conditions.
  const hitTarget = gte(state.currentProfit, rules.profitTarget) && !isZero(rules.profitTarget);
  const daysMet =
    rules.minimumTradingDays === undefined || state.tradingDaysCompleted >= rules.minimumTradingDays;
  const consistencyMet =
    rules.consistencyLimitPercent === undefined ||
    lte(aux.consistencyPercent, rules.consistencyLimitPercent);
  if (hitTarget && daysMet && consistencyMet) return "PASSED";

  if (hitTarget && !consistencyMet) aux.reasons.push("Profit target met but consistency rule not satisfied");
  if (hitTarget && !daysMet) aux.reasons.push("Profit target met but minimum trading days not reached");
  return "IN_PROGRESS";
}
